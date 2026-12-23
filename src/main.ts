import { App, installTestHook } from './app/index.ts';

const app = new App(
  document.querySelector<HTMLCanvasElement>('#stage')!,
  document.querySelector<HTMLElement>('#ui')!,
);

// With ?qa=1 the game stands still, and is moved on by a script.
if (new URLSearchParams(location.search).get('qa') === '1') installTestHook(app);
else app.run();
