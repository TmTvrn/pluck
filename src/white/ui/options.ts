// Keep the file playable with storage disabled, including file:// and private tabs.
export function saved(key: string): string | null {
  try {
    return localStorage.getItem('pluck.white.' + key);
  } catch {
    return null;
  }
}
export function save(key: string, value: string): void {
  try {
    localStorage.setItem('pluck.white.' + key, value);
  } catch {
    /* Session only. */
  }
}

const labels = {
  ArrowUp: 'Up',
  ArrowLeft: 'Left',
  ArrowDown: 'Down',
  ArrowRight: 'Right',
  KeyC: 'Shoot',
  KeyX: 'Catch',
  KeyZ: 'Dash',
};

const codes = Object.keys(labels) as (keyof typeof labels)[];
const bindings = new Map<string, string>(codes.map((code) => [code, code]));
function bind(action: string, code: string): void {
  const other = codes.find((key) => bindings.get(key) === code);
  if (other) bindings.set(other, bindings.get(action)!);
  bindings.set(action, code);
}
for (const key of codes) {
  const code = saved(key);
  if (code) bind(key, code);
}
export function mapped(code: string): string {
  return codes.find((key) => bindings.get(key) === code) ?? (bindings.has(code) ? '' : code);
}
export function keyName(action: string): string {
  return bindings
    .get(action)!
    .replace(/^(Key|Digit)/, '')
    .replace('ArrowUp', '↑')
    .replace('ArrowDown', '↓')
    .replace('ArrowLeft', '←')
    .replace('ArrowRight', '→');
}

type Mixer = { isMuted: boolean; toggle(): void; setVolume: (level: number) => void };
export function preferences(root: HTMLElement, sound: Mixer, release: () => void, restart: () => void) {
  const pause = document.createElement('button');
  pause.className = 'pause';
  pause.ariaLabel = 'Pause and settings';
  const panel = document.createElement('dialog');
  panel.ariaLabel = 'Paused';
  panel.innerHTML = `<h2>Pause</h2>
    <button class="resume">Continue</button>
    <button class="restart">Start over</button>
    <label>Sound <input type="range" min="0" max="100" step="5"></label>
    <label>Calm motion <input type="checkbox"></label>
    <details><summary>Change keys</summary><section></section></details>`;
  root.append(pause, panel);
  const grid = panel.querySelector('section')!;
  const volume = panel.querySelector<HTMLInputElement>('input[type=range]')!;
  const calm = panel.querySelector<HTMLInputElement>('input[type=checkbox]')!;
  volume.value = saved('volume') ?? '100';
  calm.checked = (saved('calm') ?? String(matchMedia('(prefers-reduced-motion: reduce)').matches)) === 'true';
  let lastVolume = Number(volume.value) || 100;
  const apply = () => {
    const level = Number(volume.value);
    if (level) lastVolume = level;
    root.classList.toggle('calm', calm.checked);
    if (panel.open) return;
    sound.setVolume(level / 100);
    if (sound.isMuted) sound.toggle();
  };
  apply();
  volume.oninput = () => {
    save('volume', volume.value);
    apply();
  };
  calm.onchange = () => {
    save('calm', String(calm.checked));
    apply();
  };
  let choosing: string | undefined;
  const refresh = () => {
    codes.forEach((code, i) => {
      grid.children[i]!.textContent = labels[code] + ' · ' + (choosing === code ? '…' : keyName(code));
    });
  };
  for (const code of codes) {
    const button = document.createElement('button');
    button.onclick = () => {
      choosing = code;
      refresh();
    };
    grid.append(button);
  }
  refresh();
  const toggle = () => {
    if (panel.open) panel.close();
    else {
      release();
      panel.showModal();
      if (!sound.isMuted) sound.toggle();
    }
  };
  pause.onclick = toggle;
  panel.querySelector<HTMLButtonElement>('.resume')!.onclick = toggle;
  const startOver = (): void => {
    toggle();
    restart();
  };
  panel.querySelector<HTMLButtonElement>('.restart')!.onclick = startOver;
  panel.onclose = () => {
    choosing = undefined;
    refresh();
    apply();
    pause.blur();
  };
  addEventListener(
    'keydown',
    (event) => {
      if (!panel.open) return;
      event.stopImmediatePropagation();
      if (event.code === 'Escape') return;
      if (event.code === 'KeyP') {
        event.preventDefault();
        if (!event.repeat) toggle();
        return;
      }
      if (!choosing && event.code === 'KeyR') {
        event.preventDefault();
        if (!event.repeat) startOver();
        return;
      }
      if (!choosing) {
        const step = { ArrowUp: -1, ArrowDown: 1 }[event.code];
        if (step) {
          event.preventDefault();
          walk(step);
        }
        return;
      }
      event.preventDefault();
      if (
        event.repeat ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.code === 'KeyM' ||
        !/^(Key[A-Z]|Digit[0-9]|Arrow(Up|Down|Left|Right))$/.test(event.code)
      )
        return;
      bind(choosing, event.code);
      for (const code of codes) save(code, bindings.get(code)!);
      choosing = undefined;
      refresh();
    },
    true,
  );
  /** Up and down through what can be chosen, for arrows and pads. */
  const walk = (step: number): void => {
    const all = [...panel.querySelectorAll<HTMLElement>('button, input, summary')].filter(
      (each) => each.offsetParent,
    );
    const now = all.indexOf(document.activeElement as HTMLElement);
    all[(now + step + all.length) % all.length]!.focus();
  };
  return {
    panel,
    /** A gamepad in the open panel: up, down, left and right, choose, and back. */
    steer(button: number): void {
      const at = document.activeElement;
      if (button === 12 || button === 13) walk(button === 12 ? -1 : 1);
      else if (button === 1 || button === 9) toggle();
      else if (button === 3) startOver();
      else if (at instanceof HTMLInputElement && at.type === 'range' && (button === 14 || button === 15)) {
        at[button === 14 ? 'stepDown' : 'stepUp'](2);
        at.dispatchEvent(new Event('input'));
      } else if (button === 0 && at instanceof HTMLElement) at.click();
    },
    calm,
    toggle,
    mute() {
      volume.value = Number(volume.value) ? '0' : String(lastVolume);
      save('volume', volume.value);
      apply();
    },
  };
}
