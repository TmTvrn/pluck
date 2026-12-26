// Pluck in a window of its own. Everything it needs lies in game/; it never goes to the net.
const {
  Menu,
  app,
  BrowserWindow,
  ipcMain,
  net,
  powerSaveBlocker,
  protocol,
  screen,
  session,
} = require('electron');
const { existsSync } = require('node:fs');
const { join, normalize, sep } = require('node:path');
const { pathToFileURL } = require('node:url');
const { read, write } = require('./keeper.cjs');

const GAME = join(__dirname, 'game');
const HOME = 'app://pluck/white.html';
const isDeck = process.env.SteamDeck === '1' || process.env.SteamGamepadUI === '1';
const isMac = process.platform === 'darwin';
/** Opens it, looks whether it plays, says so and leaves. */
const isCheck = process.argv.includes('--check');

// A fixed name, whatever the package is called: this is where Steam Cloud has to look.
app.setPath('userData', join(app.getPath('appData'), isCheck ? 'Pluck check' : 'Pluck'));
const SAVES = join(app.getPath('userData'), 'saves.json');
const WINDOW = join(app.getPath('userData'), 'window.json');

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
// Steam's overlay hooks into the process that draws. It has to be this one.
if (process.platform === 'win32') app.commandLine.appendSwitch('in-process-gpu');

// Its own kind of address, so that modules load and storage has a home. A file:// page has neither.
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, codeCache: true } },
]);

/** Whether enough of its upper edge to take hold of would be on a screen that is there today. */
const canBeSeen = ({ x, y, width }) =>
  [x, y, width].every(Number.isFinite) &&
  screen.getAllDisplays().some(({ workArea: at }) => {
    const across = Math.min(x + width, at.x + at.width) - Math.max(x, at.x);
    return across > 160 && y >= at.y - 10 && y < at.y + at.height - 80;
  });

let win;
function open() {
  const kept = read(WINDOW) ?? {};
  win = new BrowserWindow({
    width: kept.width ?? 1280,
    height: kept.height ?? 720,
    ...(canBeSeen(kept) && { x: kept.x, y: kept.y }),
    minWidth: 640,
    minHeight: 360,
    fullscreen: !isCheck && (isDeck || (kept.isFull ?? true)),
    show: false,
    title: 'Pluck',
    icon: join(__dirname, 'icon.png'),
    backgroundColor: '#efeaf6',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      additionalArguments: isDeck ? ['--pluck-deck'] : [],
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      devTools: !app.isPackaged,
    },
  });
  win.once('ready-to-show', () => win.show());

  const remember = () => {
    if (!win || win.isDestroyed() || win.isMinimized()) return;
    const { x, y, width, height } = win.getNormalBounds();
    write(WINDOW, { x, y, width, height, isFull: win.isFullScreen() });
  };
  let soon;
  for (const what of ['resize', 'move', 'enter-full-screen', 'leave-full-screen'])
    win.on(what, () => {
      clearTimeout(soon);
      soon = setTimeout(remember, 400);
    });
  win.on('close', remember);

  const { webContents } = win;
  webContents.on('before-input-event', (event, { type, key, alt, isAutoRepeat }) => {
    if (type !== 'keyDown' || isAutoRepeat) return;
    if (key === 'F11' || (key === 'Enter' && alt)) {
      event.preventDefault();
      win.setFullScreen(!win.isFullScreen());
    }
  });
  // It is one page. Nothing leads out of it.
  webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  webContents.on('will-navigate', (event, url) => url !== HOME && event.preventDefault());
  // If what draws it dies, it comes back once. The saves are in the file.
  let falls = 0;
  webContents.on('render-process-gone', (_, { reason }) => {
    if (reason === 'clean-exit' || win.isDestroyed()) return;
    if (falls++) app.quit();
    else win.loadURL(HOME);
  });
  if (isCheck) check(webContents);
  void win.loadURL(isCheck ? HOME + '?qa=live' : HOME);
}

if (!isCheck && !app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });
  void app.whenReady().then(() => {
    // A Mac needs its menu for Cmd+Q. Nobody else gets one.
    Menu.setApplicationMenu(
      isMac ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'windowMenu' }]) : null,
    );
    protocol.handle('app', ({ url }) => {
      const path = normalize(join(GAME, decodeURIComponent(new URL(url).pathname)));
      if (!path.startsWith(GAME + sep) || !existsSync(path)) return new Response('', { status: 404 });
      return net.fetch(pathToFileURL(path).toString());
    });
    session.defaultSession.setPermissionRequestHandler((_, what, answer) => answer(what === 'fullscreen'));
    // A gamepad does not keep the screen awake by itself.
    powerSaveBlocker.start('prevent-display-sleep');
    open();
  });
  app.on('window-all-closed', () => app.quit());
}

ipcMain.on('saves:read', (event) => (event.returnValue = read(SAVES)));
ipcMain.on('saves:write', (event, kept) => (event.returnValue = write(SAVES, kept)));
ipcMain.on('window:is-full', (event) => (event.returnValue = !!win?.isFullScreen()));
ipcMain.handle('window:toggle-full', () => {
  const isFull = !win.isFullScreen();
  win.setFullScreen(isFull);
  return isFull;
});
ipcMain.on('window:quit', () => app.quit());

function check(webContents) {
  const fail = (why) => {
    console.error('It does not run: ' + why);
    app.exit(1);
  };
  const patience = setTimeout(() => fail('nothing after four minutes'), 240_000);
  webContents.on('console-message', ({ level, message }) => level === 'error' && console.error(message));
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const ask = (what) => webContents.executeJavaScript(what);
  const look = async () => {
    while (
      !(await ask(
        `document.body.dataset.page === 'home' && !document.querySelector('#cover.on') && !window.__white.shell.isBusy`,
      ))
    )
      await wait(500);
    // A few pictures later there is something to see.
    await wait(6000);
    const picture = await webContents.capturePage();
    const file = join(app.getPath('userData'), 'check.png');
    require('node:fs').writeFileSync(file, picture.toPNG());

    // What the page keeps gets into the file by itself, and F11 fills the screen.
    const mark = String(Date.now());
    await ask(`localStorage.setItem('pluck.check', '${mark}')`);
    await wait(6000);
    const isKept = read(SAVES)?.keys?.['pluck.check'] === mark;
    webContents.sendInputEvent({ type: 'keyDown', keyCode: 'F11' });
    await wait(2500);
    const isFull = win.isFullScreen() && (await ask('pluckDesktop.isFull()'));
    const quits = await ask(`!!document.querySelector('[data-do=quit]')`);
    clearTimeout(patience);
    console.log(
      `It runs. Saves reach the file: ${isKept}. F11 fills the screen: ${isFull}. Quit on the title: ${quits}.`,
    );
    console.log('Its picture: ' + file);
    app.exit(isKept && quits ? 0 : 1);
  };
  webContents.once('did-finish-load', () => void look().catch((error) => fail(error.message)));
}
