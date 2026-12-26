// The keys you chose, and small things kept between visits.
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

/** What can be put on another key, by the key it is on at first. */
export const KEY_LABELS = {
  ArrowUp: 'Up',
  ArrowLeft: 'Left',
  ArrowDown: 'Down',
  ArrowRight: 'Right',
  KeyC: 'Shoot',
  KeyX: 'Catch',
  KeyZ: 'Dash',
};

const codes = Object.keys(KEY_LABELS) as (keyof typeof KEY_LABELS)[];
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
/** Puts an action on another key. The action that was there takes the old one. */
export function bindKey(action: string, code: string): void {
  bind(action, code);
  for (const each of codes) save(each, bindings.get(each)!);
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
    .replace('ArrowRight', '→')
    .replace(/^Shift.*/, 'Shift');
}
