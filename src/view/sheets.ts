// OWNER: Papermaker. Sheets of cut paper, kept as tiles. A sheet is described by a mask (what is paper, what is hole);
// the thickness, the lit edge and the hard shadow falling through the holes all come from that one mask.
// Each tile also remembers roughly where it is solid and where it is empty, so a stack of sheets paints each pixel about once.
import type { Frame } from './kit.ts';
import { LIGHT, grain } from './kit.ts';

export interface Paints { face: string; side: string; lit: string; shadow: string; /** Opacity of the shadow. */ dark: number; print: string; ink: string; }
export interface Sheet {
  key: string; /** 1 moves with the world, 0 is glued to the glass. */ p: number; /** Where layer and world agree. */ x: number; y: number;
  /** Nothing is drawn beyond this distance from x, y (in layer units). */ reach: number; /** Sharpness: far paper is softer. */ fine: number; /** Shadow length and paper thickness, in units. */ fall: number; thick: number; /** Tinted film rather than card: never hides what is behind it. */ glass?: boolean;
  paints: (day: boolean) => Paints; mask: (c: CanvasRenderingContext2D, x: number, y: number, r: number) => void; print?: (c: CanvasRenderingContext2D, p: Paints, x: number, y: number, r: number) => void;
  /** Paints itself instead: solid tells which parts it fills completely. */ raw?: (c: CanvasRenderingContext2D, day: boolean, x: number, y: number, r: number) => void;
}
const BLOCK = 400; // units a tile covers at full sharpness
const N = 16; const M = 2; const W = N + M * 2; // the rough map of a tile, and its margin
const EMPTY = 0; const MIXED = 1; const SOLID = 2;
const scratch = (o?: CanvasRenderingContext2DSettings): CanvasRenderingContext2D => { const k = document.createElement('canvas'); k.width = k.height = 1; return k.getContext('2d', o)!; };
interface Tile { image: HTMLCanvasElement | null; used: number; /** EMPTY, MIXED or SOLID, N by N. */ map?: Uint8Array; all: number; }
/** A tile placed on the screen, in device pixels; sx, sy, sw, sh pick a part of its image when it stands in for a finer one. */
interface Laid { tile: Tile; x: number; y: number; w: number; h: number; sx: number; sy: number; part: number; }
const spanOf = (s: Sheet, lod: number): number => BLOCK * 2 ** lod / Math.min(1, s.fine * 1.4);

export class Sheets {
  private tiles = new Map<string, Tile>(); private stencil = scratch(); private tinted = scratch(); private rough = scratch({ willReadFrequently: true }); private pixels = 0; private frame = 0; private left = 0; private base = 1; private urgent = 0;
  private wanted: (() => void)[] = []; private later: (() => void)[] = [];
  /** Device pixels per unit at normal zoom. */
  resize(perUnit: number): void { const b = Math.min(1.7, Math.max(0.6, perUnit)); if (b !== this.base) { this.base = b; this.flush(); } }
  flush(): void { this.tiles.clear(); this.pixels = 0; this.wanted = []; this.later = []; }
  /** Where we are heading has changed: forget the old guesses. */
  renew(): void { this.wanted = []; }
  get idle(): boolean { return !this.later.length; }

  /** Call once a frame: how long may be spent painting tiles ahead of need. */
  begin(budget: number): void {
    this.frame++; this.left = budget; const until = performance.now() + budget * (this.urgent ? 1 : 0.6); this.urgent = Math.max(0, this.urgent - 1);
    while ((this.wanted.length || this.later.length) && performance.now() < until) (this.wanted.shift() ?? this.later.shift())!();
    if (this.pixels > 60e6) { const old = [...this.tiles].filter(([, t]) => t.used < this.frame - 90).sort((a, b) => a[1].used - b[1].used); for (const [k, t] of old) { if (this.pixels < 44e6) break; this.pixels -= (t.image?.width ?? 0) ** 2; this.tiles.delete(k); } }
  }

  private paint(s: Sheet, day: boolean, lod: number, i: number, j: number): Tile {
    const span = spanOf(s, lod); const q = this.base * s.fine / 2 ** lod; const px = Math.max(8, Math.round(span * q)); const k = px / span; const x = i * span; const y = j * span; const used = this.frame; const nothing: Tile = { image: null, used, all: EMPTY };
    const cx = x + span / 2; const cy = y + span / 2; if (Math.hypot(Math.max(0, Math.abs(cx) - span / 2), Math.max(0, Math.abs(cy) - span / 2)) > s.reach) return nothing;
    const r = span * 0.75 + s.fall + 8;
    // First a thumbnail of the mask: what is solid, what is empty, and is there an edge here at all?
    const z = this.rough; if (z.canvas.width !== W) z.canvas.width = z.canvas.height = W; const u = N / span; z.setTransform(1, 0, 0, 1, 0, 0); z.globalAlpha = 1; z.globalCompositeOperation = 'source-over'; z.clearRect(0, 0, W, W); z.save(); z.setTransform(u, 0, 0, u, M - x * u, M - y * u); z.fillStyle = z.strokeStyle = '#fff'; z.lineCap = z.lineJoin = 'round'; if (s.raw) s.mask(z, cx, cy, r); else s.mask(z, cx, cy, r * 1.2); z.restore();
    const seen = z.getImageData(0, 0, W, W).data; let least = 255; let most = 0; for (let n = 3; n < seen.length; n += 4) { least = Math.min(least, seen[n]!); most = Math.max(most, seen[n]!); } if (!most) return nothing;
    const whole = least === 255 && !s.glass; const map = new Uint8Array(N * N); let all = -1;
    for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) { let lo = 255; let hi = 0; for (let v = -M; v <= M; v++) for (let h = -M; h <= M; h++) { const t = seen[((b + M + v) * W + a + M + h) * 4 + 3]!; hi = Math.max(hi, t); if (Math.abs(v) < 2 && Math.abs(h) < 2) lo = Math.min(lo, t); } const m = !hi ? EMPTY : lo === 255 && !s.glass ? SOLID : MIXED; map[b * N + a] = m; all = all === -1 || all === m ? m : MIXED; }
    if (all === EMPTY) return nothing;
    const paints = s.paints(day); const image = document.createElement('canvas'); image.width = image.height = px; const o = image.getContext('2d', { alpha: all !== SOLID })!; this.pixels += px * px; const tile: Tile = { image, used, map, all };
    const place = (c: CanvasRenderingContext2D, pad: number): void => { c.setTransform(k, 0, 0, k, pad - x * k, pad - y * k); c.lineCap = c.lineJoin = 'round'; };
    if (s.raw) { place(o, 0); s.raw(o, day, cx, cy, r); return tile; }
    if (whole) { o.fillStyle = paints.face; o.fillRect(0, 0, px, px); if (s.print) { o.save(); place(o, 0); s.print(o, paints, cx, cy, r); o.restore(); } grain(o, s.fine); return tile; } // no edges: no shadows to work out
    const pad = Math.ceil((s.fall + s.thick + 3) * k); const n = px + pad * 2; const m = this.stencil; const t = this.tinted;
    if (m.canvas.height < n || m.canvas.width < n) for (const c of [m, t]) c.canvas.width = c.canvas.height = n;
    m.setTransform(1, 0, 0, 1, 0, 0); m.globalCompositeOperation = 'source-over'; m.clearRect(0, 0, n, n); m.save(); place(m, pad); m.fillStyle = m.strokeStyle = '#fff'; s.mask(m, cx, cy, r); m.restore();
    const tint = (color: string): void => { t.setTransform(1, 0, 0, 1, 0, 0); t.globalAlpha = 1; t.globalCompositeOperation = 'source-over'; t.clearRect(0, 0, n, n); t.drawImage(m.canvas, 0, 0, n, n, 0, 0, n, n); t.globalCompositeOperation = 'source-in'; t.fillStyle = color; t.fillRect(0, 0, n, n); };
    const lay = (ux: number, uy: number): void => o.drawImage(t.canvas, pad - ux * k, pad - uy * k, px, px, 0, 0, px, px);
    tint(paints.shadow); for (const d of [1, 0.66, 0.36]) { o.globalAlpha = paints.dark * 0.5; lay(-LIGHT.x * s.fall * d, -LIGHT.y * s.fall * d); }
    o.globalAlpha = 1; tint(paints.side); for (let d = s.thick; d > 0.3; d -= Math.max(0.6, 1 / k)) lay(-LIGHT.x * d, -LIGHT.y * d);
    o.globalCompositeOperation = 'destination-out'; lay(0, 0); o.globalCompositeOperation = 'source-over';
    tint(paints.lit); lay(0, 0); tint(paints.face); t.globalCompositeOperation = 'source-atop'; if (s.print) { t.save(); place(t, pad); s.print(t, paints, cx, cy, r); t.restore(); } t.save(); t.beginPath(); t.rect(0, 0, n, n); t.clip(); grain(t, s.fine); t.restore();
    const rim = Math.max(1.1, 1.15 / k); lay(-LIGHT.x * rim, -LIGHT.y * rim);
    return tile;
  }
  private name = (s: Sheet, day: boolean, lod: number, i: number, j: number): string => `${s.key}${day ? '*' : ''}|${lod}|${i}|${j}`;
  private take(s: Sheet, day: boolean, lod: number, i: number, j: number, must: boolean): Tile | undefined {
    const key = this.name(s, day, lod, i, j); let tile = this.tiles.get(key);
    if (!tile) { if (!must && this.left <= 0) return undefined; const from = performance.now(); tile = this.paint(s, day, lod, i, j); this.left -= performance.now() - from; this.tiles.set(key, tile); }
    tile.used = this.frame; return tile;
  }
  /** Tiles of a sheet across a box around the world point it will be seen from, painted when there is time. */
  prepare(s: Sheet, day: boolean, camX: number, camY: number, halfW: number, halfH: number, lod: number, late = false): void {
    const list = late ? this.later : this.wanted; const span = spanOf(s, lod); const lx = (camX - s.x) * s.p; const ly = (camY - s.y) * s.p;
    for (let j = Math.floor((ly - halfH) / span); j <= Math.floor((ly + halfH) / span); j++) for (let i = Math.floor((lx - halfW) / span); i <= Math.floor((lx + halfW) / span); i++) if (!this.tiles.has(this.name(s, day, lod, i, j)) && list.length < 400) list.push(() => { this.take(s, day, lod, i, j, true); });
  }
  lod(f: Frame): number { const k = 1 / f.px / this.base; return k > 0.6 ? 0 : k > 0.3 ? 1 : 2; }

  /** Finds the tiles of one sheet for this view. Only the coarse version is ever painted late; the fine one follows when there is time. */
  private lay(f: Frame, s: Sheet, day: boolean, m: DOMMatrix, W2: number, H2: number): Laid[] {
    const { cam } = f; const lod = this.lod(f); const span = spanOf(s, lod); const ox = s.x + (cam.x - s.x) * (1 - s.p); const oy = s.y + (cam.y - s.y) * (1 - s.p); const out: Laid[] = []; // layer 0,0 in the world, now
    const X = (i: number): number => Math.round((ox + i * span) * m.a + m.e); const Y = (j: number): number => Math.round((oy + j * span) * m.d + m.f); // whole pixels, so tiles meet without a seam
    const i1 = Math.floor((f.view.x1 - ox) / span + 0.05); const j1 = Math.floor((f.view.y1 - oy) / span + 0.05);
    for (let j = Math.floor((f.view.y0 - oy) / span - 0.05); j <= j1; j++) for (let i = Math.floor((f.view.x0 - ox) / span - 0.05); i <= i1; i++) {
      const x = X(i); const y = Y(j); const w = X(i + 1) - x; const h = Y(j + 1) - y; if (x >= W2 || y >= H2 || x + w <= 0 || y + h <= 0) continue; let tile = this.take(s, day, lod, i, j, false);
      if (!tile) {
        const seen = Math.min(x + w, W2) - Math.max(x, 0); const tall = Math.min(y + h, H2) - Math.max(y, 0); const kids = lod ? [0, 1, 2, 3].map((n) => this.tiles.get(this.name(s, day, lod - 1, i * 2 + (n & 1), j * 2 + (n >> 1)))) : [];
        if (kids.length && kids.every(Boolean)) { this.prefer(s, day, lod, i, j); kids.forEach((t, n) => { t!.used = this.frame; const hw = Math.floor(w / 2); const hh = Math.floor(h / 2); const rx = n & 1; const ry = n >> 1; out.push({ tile: t!, x: x + rx * hw, y: y + ry * hh, w: rx ? w - hw : hw, h: ry ? h - hh : hh, sx: 0, sy: 0, part: 1 }); }); continue; }
        this.prefer(s, day, lod, i, j); const up = this.tiles.get(this.name(s, day, lod + 1, i >> 1, j >> 1)); if (!up && Math.min(seen / w, tall / h) < 0.14) continue; // a few frames late at the very edge is better than a hitch
        tile = up ?? this.take(s, day, lod + 1, i >> 1, j >> 1, true)!; tile.used = this.frame; out.push({ tile, x, y, w, h, sx: (i & 1) / 2, sy: (j & 1) / 2, part: 0.5 }); continue;
      }
      out.push({ tile, x, y, w, h, sx: 0, sy: 0, part: 1 });
    }
    return out;
  }
  private prefer(s: Sheet, day: boolean, lod: number, i: number, j: number): void { this.urgent = 6; if (this.wanted.length < 400) this.wanted.unshift(() => { if (!this.tiles.has(this.name(s, day, lod, i, j))) this.take(s, day, lod, i, j, true); }); }

  private cover = new Uint8Array(0); private state: Uint8Array[] = [];
  /** Draws a stack, back to front. Entries that are functions are drawn in place. The screen is cut into small squares, and in each only what can be seen is painted. */
  draw(f: Frame, stack: readonly (Sheet | (() => void))[], day: boolean): void {
    const { c } = f; const W2 = c.canvas.width; const H2 = c.canvas.height; const m = c.getTransform(); const size = Math.max(24, Math.round(H2 / 26)); const nx = Math.ceil(W2 / size); const ny = Math.ceil(H2 / size); const cells = nx * ny;
    if (this.cover.length !== cells) { this.cover = new Uint8Array(cells); this.state = []; } const { cover } = this; cover.fill(0);
    const laid = stack.map((s) => typeof s === 'function' ? undefined : this.lay(f, s, day, m, W2, H2));
    // From the top down: what does each square see of each sheet?
    for (let n = stack.length - 1; n >= 0; n--) {
      const tiles = laid[n]; if (!tiles) continue; const st = this.state[n] ??= new Uint8Array(cells); st.fill(EMPTY); if (!tiles.length) continue; const solid = SOLID; const low = this.low.length === cells ? this.low : this.low = new Uint8Array(cells); low.fill(9); const area = this.area.length === cells ? this.area : this.area = new Float32Array(cells); area.fill(0);
      for (const t of tiles) {
        if (t.tile.all === EMPTY) continue; const a0 = Math.max(0, Math.floor(t.x / size)); const a1 = Math.min(nx - 1, Math.floor((t.x + t.w - 1) / size)); const b0 = Math.max(0, Math.floor(t.y / size)); const b1 = Math.min(ny - 1, Math.floor((t.y + t.h - 1) / size)); const kx = N * t.part / t.w; const ky = N * t.part / t.h;
        for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
          const q = b * nx + a; if (cover[q]! > n) continue; const l = Math.max(t.x, a * size); const r = Math.min(t.x + t.w, (a + 1) * size, W2); const u = Math.max(t.y, b * size); const d = Math.min(t.y + t.h, (b + 1) * size, H2); if (r <= l || d <= u) continue;
          let lo = t.tile.all; let hi = t.tile.all; if (lo === MIXED) { lo = SOLID; hi = EMPTY; const x0 = Math.floor((l - t.x) * kx + t.sx * N); const x1 = Math.min(N - 1, Math.floor((r - t.x) * kx + t.sx * N - 1e-4)); const y0 = Math.floor((u - t.y) * ky + t.sy * N); const y1 = Math.min(N - 1, Math.floor((d - t.y) * ky + t.sy * N - 1e-4)); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const v = t.tile.map![y * N + x]!; if (v < lo) lo = v; if (v > hi) hi = v; } }
          if (hi > EMPTY) st[q] = MIXED; if (lo < low[q]!) low[q] = lo; area[q]! += (r - l) * (d - u);
        }
      }
      for (let q = 0; q < cells; q++) if (low[q] === solid) { const a = q % nx; const b = (q - a) / nx; if (area[q]! >= (Math.min(W2, (a + 1) * size) - a * size) * (Math.min(H2, (b + 1) * size) - b * size) - 0.5) cover[q] = n + 1; }
    }
    // From the bottom up: paint only that, in runs.
    stack.forEach((s, n) => {
      if (typeof s === 'function') { s(); return; } const st = this.state[n]!; c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
      for (const t of laid[n]!) {
        if (!t.tile.image) continue; const iw = t.tile.image.width; const kx = iw * t.part / t.w; const ky = iw * t.part / t.h; const a0 = Math.max(0, Math.floor(t.x / size)); const a1 = Math.min(nx - 1, Math.floor((t.x + t.w - 1) / size)); const b0 = Math.max(0, Math.floor(t.y / size)); const b1 = Math.min(ny - 1, Math.floor((t.y + t.h - 1) / size));
        const put = (a: number, z: number, b: number, e: number): void => { const l = Math.max(t.x, a * size, 0); const r = Math.min(t.x + t.w, (z + 1) * size, W2); const u = Math.max(t.y, b * size, 0); const d = Math.min(t.y + t.h, (e + 1) * size, H2); if (r > l && d > u) c.drawImage(t.tile.image!, t.sx * iw + (l - t.x) * kx, t.sy * iw + (u - t.y) * ky, (r - l) * kx, (d - u) * ky, l, u, r - l, d - u); };
        let open: { a: number; z: number; b: number; e: number }[] = []; // runs that may still grow downward
        for (let b = b0; b <= b1; b++) { const next: typeof open = []; for (let a = a0; a <= a1; a++) { const q = b * nx + a; if (!st[q] || cover[q]! > n + 1) continue; let z = a; while (z < a1 && st[q + z + 1 - a] && cover[q + z + 1 - a]! <= n + 1) z++; const same = open.find((o) => o.a === a && o.z === z); if (same) { same.e = b; next.push(same); open = open.filter((o) => o !== same); } else next.push({ a, z, b, e: b }); a = z; } for (const o of open) put(o.a, o.z, o.b, o.e); open = next; }
        for (const o of open) put(o.a, o.z, o.b, o.e);
      }
      c.restore();
    });
  }
  private low = new Uint8Array(0); private area = new Float32Array(0);
}
