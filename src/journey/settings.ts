// What you have set: how loud, how calm, how big. Kept apart from the journey, so that a new journey changes none of it.
// Its page is pages/settings.ts, the keys and the gamepad are kept by engine/ui.
import { save, saved } from '../engine/ui/index.ts';
import type { Picture } from '../engine/view/index.ts';

interface Hears {
  setVolume(level: number): void;
  setMusic(level: number): void;
}

export class Settings {
  volume = percent('volume', 100);
  music = percent('music', 100);
  shake = percent('shake', 100);
  rumble = percent('rumble', 100);
  /** Auto finds the best picture the machine keeps up with. */
  picture = pictureOf(saved('picture'));
  onPicture: (picture: Picture) => void = () => {};
  /** So that the hand can tell how strong it is now. */
  onRumble: () => void = () => {};
  isCalm = (saved('calm') ?? String(matchMedia('(prefers-reduced-motion: reduce)').matches)) === 'true';
  isBig = saved('big') === 'true';
  private before = 100;
  private readonly root: HTMLElement;
  private readonly sound: Hears;

  constructor(root: HTMLElement, sound: Hears) {
    this.root = root;
    this.sound = sound;
    this.apply();
  }

  mute(): void {
    if (this.volume) this.before = this.volume;
    this.volume = this.volume ? 0 : this.before;
    save('volume', String(this.volume));
    this.apply();
  }

  choosePicture(picture: Picture): void {
    this.picture = picture;
    save('picture', picture);
    this.onPicture(picture);
  }

  /** Something on the page was moved. */
  hear({ name, value, checked, style }: HTMLInputElement): void {
    if (name === 'volume' || name === 'music' || name === 'shake' || name === 'rumble') {
      this[name] = Number(value);
      style.setProperty('--v', value);
      save(name, value);
      if (name === 'rumble') this.onRumble();
    } else if (name === 'isCalm' || name === 'isBig') {
      this[name] = checked;
      save(name === 'isCalm' ? 'calm' : 'big', String(checked));
    } else return;
    this.apply();
  }

  private apply(): void {
    this.root.classList.toggle('calm', this.isCalm);
    this.root.classList.toggle('big', this.isBig);
    this.sound.setVolume(this.volume / 100);
    this.sound.setMusic(this.music / 100);
  }
}

const pictureOf = (kept: string | null): Picture => (kept === 'low' || kept === 'high' ? kept : 'auto');

function percent(key: string, otherwise: number): number {
  const kept = saved(key);
  const value = Number(kept);
  return kept === null || !Number.isFinite(value) ? otherwise : Math.min(100, Math.max(0, value));
}
