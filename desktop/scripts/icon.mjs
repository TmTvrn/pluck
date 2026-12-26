// Draws icon.png: the top itself, out of the real game, in front of its own evening sky.
//   node desktop/scripts/icon.mjs
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const root = resolve(here, '..');
const find = createRequire(root + '/');
const { createServer } = await import(pathToFileURL(find.resolve('vite')).href);
const { chromium } = find('playwright');
const server = await createServer({
  root,
  server: { port: 7100 + (process.pid % 300), host: '127.0.0.1', hmr: false, watch: null },
  logLevel: 'error',
});
await server.listen();
const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });
page.on('pageerror', (error) => console.error(error.message));
await page.goto(
  `http://127.0.0.1:${server.httpServer.address().port}/white.html?qa=1&quality=high&land=white`,
);
await page.waitForFunction(() => window.__white);
const url = await page.evaluate(async () => {
  const w = window.__white;
  w.start(7, 'white');
  w.step(3, (world) => {
    Object.assign(world.top, { vx: 0, vy: 0, safe: 0, spin: 0.3 });
    return {};
  });
  const { scene, rig, renderer } = w.view;
  const { top } = w.world;
  Object.assign(top, { turn: 0.32 });
  const body = scene.children.find(
    (it) =>
      it.isGroup &&
      it.children[0]?.children.length > 6 &&
      it.position.distanceTo({ x: top.x, y: it.position.y, z: top.y }) < 5,
  );
  if (!body) throw new Error('Where is the top?');
  for (const it of scene.children) if (it !== body && !it.isLight) it.visible = false;
  scene.fog = null;
  // Nobody chooses what is in view here.
  scene.traverse((it) => (it.onBeforeShadow = it.onAfterShadow = () => {}));
  body.rotation.set(0.1, 0, -0.16);
  const lens = rig.lens;
  lens.fov = 17;
  lens.aspect = 1;
  lens.near = 10;
  lens.updateProjectionMatrix();
  lens.position.set(top.x - 60, 215, top.y + 420);
  lens.lookAt(top.x, 26, top.y);
  const Color = scene.background.constructor;
  const take = async (color) => {
    scene.background = new Color(color);
    renderer.setRenderTarget(null);
    renderer.setPixelRatio(1);
    renderer.setSize(1024, 1024, false);
    renderer.render(scene, lens);
    const image = new Image();
    image.src = renderer.domElement.toDataURL();
    await image.decode();
    const flat = Object.assign(document.createElement('canvas'), { width: 1024, height: 1024 }).getContext(
      '2d',
    );
    flat.drawImage(image, 0, 0);
    return flat.getImageData(0, 0, 1024, 1024);
  };
  // Once on black and once on white: the difference is what can be seen through.
  const [dark, light] = [await take('#000000'), await take('#ffffff')];
  for (let i = 0; i < dark.data.length; i += 4) {
    const clear = Math.max(0, light.data[i + 1] - dark.data[i + 1]) / 255;
    const solid = 1 - clear;
    for (let k = 0; k < 3; k++) dark.data[i + k] = solid ? Math.min(255, dark.data[i + k] / solid) : 0;
    dark.data[i + 3] = solid * 255;
  }
  const canvas = () => Object.assign(document.createElement('canvas'), { width: 1024, height: 1024 });
  const [cut, all] = [canvas(), canvas()];
  cut.getContext('2d').putImageData(dark, 0, 0);
  const pen = all.getContext('2d');
  // A glazed tile with the evening in it.
  pen.beginPath();
  pen.roundRect(40, 40, 944, 944, 220);
  pen.save();
  pen.clip();
  const sky = pen.createLinearGradient(0, 40, 0, 984);
  for (const [at, color] of [
    [0, '#8b6cf0'],
    [0.38, '#f58fc4'],
    [0.62, '#ffbf86'],
    [0.621, '#ff3f6c'],
    [1, '#d3104e'],
  ])
    sky.addColorStop(at, color);
  pen.fillStyle = sky;
  pen.fillRect(0, 0, 1024, 1024);
  // The ground it spins on, with the groove it runs in.
  const oval = (x, y, rx, ry, color) => {
    pen.fillStyle = color;
    pen.beginPath();
    pen.ellipse(x, y, rx, ry, 0, 0, 7);
    pen.fill();
  };
  oval(512, 860, 640, 270, '#ff5a78');
  oval(512, 868, 500, 190, '#b90d49');
  oval(512, 876, 484, 178, '#f22f62');
  pen.filter = 'blur(16px)';
  oval(520, 826, 270, 52, '#6d0636aa');
  pen.filter = 'none';
  pen.drawImage(cut, -51, 62, 1126, 1126);
  const shine = pen.createLinearGradient(0, 40, 0, 330);
  shine.addColorStop(0, '#ffffff66');
  shine.addColorStop(1, '#ffffff00');
  pen.strokeStyle = shine;
  pen.lineWidth = 34;
  pen.beginPath();
  pen.roundRect(40, 40, 944, 944, 220);
  pen.stroke();
  pen.restore();
  return all.toDataURL('image/png');
});
writeFileSync(resolve(here, 'icon.png'), Buffer.from(url.split(',')[1], 'base64'));
await browser.close();
await server.close();
console.log('desktop/icon.png');
