// OWNER: Mechanic. Arrows and Z X C first, then gamepad and touch. Presses wait until spent().
import type { Intent } from './types.ts';
export class Input {
  onKey: (code: string) => void = () => {}; onPress: () => void = () => {}; device: 'keys' | 'touch' | 'pad' = 'keys';
  private keys = new Set<string>(); private surge = false; private wear = false;
  constructor(_target: HTMLElement) {
    addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey || e.altKey) return; if (/^(Arrow|Key[ZXC]$|Space|Enter)/.test(e.code)) e.preventDefault(); if (e.repeat) return; this.keys.add(e.code); if (e.code === 'KeyZ') this.surge = true; if (e.code === 'KeyC') this.wear = true; this.onKey(e.code); if (/^(KeyX|Space|Enter)$/.test(e.code)) this.onPress(); });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); });
  }
  spent(): void { this.surge = this.wear = false; }
  clear(): void { this.keys.clear(); this.spent(); }
  read(): Intent { const k = (a: string): number => Number(this.keys.has(a)); let x = k('ArrowRight') - k('ArrowLeft'); let y = k('ArrowDown') - k('ArrowUp'); if (x && y) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; } return { x, y, net: this.keys.has('KeyX') || this.keys.has('Space'), surge: this.surge, wear: this.wear }; }
}
