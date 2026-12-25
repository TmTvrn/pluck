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

type Mixer = { isMuted: boolean; toggle(): void; setVolume?: (level: number) => void };
export function preferences(root: HTMLElement, sound: Mixer, release: () => void) {
  const pause = document.createElement('button');
  pause.className = 'pause';
  pause.ariaLabel = 'Pause and settings';
  pause.textContent = 'Ⅱ';
  const panel = document.createElement('dialog');
  panel.ariaLabel = 'Paused';
  panel.innerHTML = `<h2>Pause</h2>
    <label>Sound <input type="range" min="0" max="100" step="${sound.setVolume ? 5 : 100}"></label>
    <label>Calm motion <input type="checkbox"></label>
    <details><summary>Change keys</summary><section></section></details>
    <button class="resume">Continue</button>`;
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
    if (sound.setVolume && sound.isMuted && level > 0) sound.toggle();
    if (sound.setVolume) sound.setVolume(level / 100);
    else if (sound.isMuted !== (level === 0)) sound.toggle();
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
      if (!choosing) return;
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
  return {
    panel,
    calm,
    toggle,
    mute() {
      volume.value = Number(volume.value) ? '0' : String(lastVolume);
      save('volume', volume.value);
      apply();
    },
  };
}
