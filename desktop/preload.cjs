// What the page may know and do here, and the saves, which live in a file as well as in the page.
const { contextBridge, ipcRenderer } = require('electron');

const PREFIX = 'pluck.';
const STAMP = 'pluck.stamp';
/** How often it looks whether there is something new to keep, in milliseconds. */
const EVERY = 4000;

const all = () => {
  const keys = {};
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key.startsWith(PREFIX) && key !== STAMP) keys[key] = localStorage.getItem(key);
  }
  return keys;
};

// This runs before the page does, so the page finds the right saves from the start.
let last = '';
try {
  const file = ipcRenderer.sendSync('saves:read');
  if (file?.keys && Number(file.stamp) > Number(localStorage.getItem(STAMP) ?? 0)) {
    for (const key of Object.keys(all())) localStorage.removeItem(key);
    for (const [key, value] of Object.entries(file.keys))
      if (key.startsWith(PREFIX)) localStorage.setItem(key, String(value));
    localStorage.setItem(STAMP, String(file.stamp));
    last = JSON.stringify(all());
  }
} catch {
  /* The page has its own. */
}

function keep(isLast) {
  try {
    const keys = all();
    const now = JSON.stringify(keys);
    if (now === last) return;
    const stamp = Date.now();
    localStorage.setItem(STAMP, String(stamp));
    // On the way out nobody is left to wait for an answer.
    if (isLast) ipcRenderer.sendSync('saves:write', { stamp, keys });
    else ipcRenderer.send('saves:write', { stamp, keys });
    last = now;
  } catch {
    /* Next time. */
  }
}
setInterval(() => keep(false), EVERY);
// Later than the page's own last save, which happens on the same occasion.
addEventListener('pagehide', () => setTimeout(() => keep(true)), false);
addEventListener('beforeunload', () => keep(true));
addEventListener('unload', () => keep(true));

contextBridge.exposeInMainWorld('pluckDesktop', {
  isDeck: process.argv.includes('--pluck-deck'),
  isFull: () => ipcRenderer.sendSync('window:is-full'),
  toggleFull: () => ipcRenderer.invoke('window:toggle-full'),
  quit: () => {
    keep(true);
    ipcRenderer.send('window:quit');
  },
});
