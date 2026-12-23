// The ground itself: one surface, built once in tiles, with every land's colour and relief in it.
import * as THREE from 'three';
import type { LandId } from '../../model/index.ts';
import type { GroundSample } from '../ground/index.ts';
import { LAND_IDS, makeGroundSample, sampleGround, wellDepthAt } from '../ground/index.ts';
import { colorGround } from './ground-colors.ts';
import { groundMaterial } from './ground-material.ts';
import { LandPieces } from './land-pieces.ts';

const TILE = 1000;
/** Tiles further than this from where play happens are left to the horizon. */
const TILED_WILDS = 1000;
/** Cells along a tile's side. Lands with fine sharp patterns get more; so far out, everything gets few. */
const CELLS = 42;
const SHARP_CELLS = 68;
const FAR_CELLS = 40;
const FAR = 650;
const SHARP_LANDS: ReadonlySet<LandId> = new Set<LandId>(['gill', 'marrow', 'tendon']);
/** Far out the ground goes on in big soft steps until the air takes it, a little lower than the tiles that cover it. */
const HORIZON = { size: 24000, cells: 96, sink: 60 };
/** Under a well the ground is lowered this much, so that the dish shows and not the ground. */
const WELL_SINK = 34;
/** Room above and below a tile for waves, so that it is not culled too soon. */
const HEADROOM = 60;

/** Adds the whole ground to the scene. */
export function buildGround(scene: THREE.Scene): LandPieces[] {
  const material = groundMaterial();
  const smooth = new LandPieces(scene, { thinBeyond: 1850 });
  const sharp = new LandPieces(scene, { thinBeyond: 2650 });
  const middle = makeGroundSample();
  for (let row = -7; row <= 6; row++)
    for (let column = -7; column <= 7; column++) {
      const x = column * TILE;
      const y = row * TILE;
      sampleGround(x + TILE / 2, y + TILE / 2, middle);
      if (middle.outside >= TILED_WILDS) continue;
      const cells = cellsFor(middle);
      const fine = tileGeometry(x, y, TILE, cells);
      const pieces = cells === SHARP_CELLS ? sharp : smooth;
      pieces.add(tileMesh(fine, material, x, y), tileMesh(thinOut(fine, cells), material, x, y));
    }
  const { size, cells, sink } = HORIZON;
  scene.add(tileMesh(tileGeometry(-size / 2, -size / 2, size, cells, sink), material, -size / 2, -size / 2));
  return [smooth, sharp];
}

function cellsFor({ outside, land }: GroundSample): number {
  if (outside > FAR) return FAR_CELLS;
  return SHARP_LANDS.has(LAND_IDS[land]!) ? SHARP_CELLS : CELLS;
}

function tileMesh(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  x: number,
  y: number,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, 0, y);
  mesh.receiveShadow = true;
  return mesh;
}

const sample = makeGroundSample();
const groundColor = new THREE.Color();
const patternColor = new THREE.Color();
/** A square of ground with its corner at x0, y0. Its slopes include the relief, though its true shape does not. */
function tileGeometry(x0: number, y0: number, size: number, cells: number, sink = 0): THREE.BufferGeometry {
  const corners = cells + 1;
  const step = size / cells;
  const positions = new Float32Array(corners * corners * 3);
  const colors = new Float32Array(corners * corners * 3);
  const patternColors = new Float32Array(corners * corners * 3);
  const reliefs = new Float32Array(corners * corners * 4);
  const wildness = new Float32Array(corners * corners);
  // Heights go two steps further out on every side, so that slopes match those of the next tile.
  const heights = new Float32Array((corners + 4) ** 2);
  let at = 0;
  for (let row = -2; row < corners + 2; row++)
    for (let column = -2; column < corners + 2; column++) {
      const x = x0 + column * step;
      const y = y0 + row * step;
      sampleGround(x, y, sample);
      heights[at++] = sample.height + sample.reliefHeight * (1 - 0.8 * sample.wildness);
      if (row < 0 || column < 0 || row >= corners || column >= corners) continue;
      const corner = row * corners + column;
      const { relief } = sample;
      positions[corner * 3] = x - x0;
      positions[corner * 3 + 1] = sample.height - sink - (wellDepthAt(x, y) < 0 ? WELL_SINK : 0);
      positions[corner * 3 + 2] = y - y0;
      colorGround(x, y, sample, groundColor, patternColor);
      groundColor.toArray(colors, corner * 3);
      patternColor.toArray(patternColors, corner * 3);
      reliefs[corner * 4] = relief.pattern;
      reliefs[corner * 4 + 1] = relief.patternEdge;
      reliefs[corner * 4 + 2] = relief.grainX;
      reliefs[corner * 4 + 3] = relief.grainY;
      wildness[corner] = sample.wildness;
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(slopesOf(heights, corners, step), 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aPatternColor', new THREE.BufferAttribute(patternColors, 3));
  geometry.setAttribute('aRelief', new THREE.BufferAttribute(reliefs, 4));
  geometry.setAttribute('aWildness', new THREE.BufferAttribute(wildness, 1));
  geometry.setIndex(gridIndex(cells, 1));
  geometry.computeBoundingSphere();
  geometry.boundingSphere!.radius += HEADROOM;
  return geometry;
}

/** Normals from a grid of heights with two spare rows and columns all round. */
function slopesOf(heights: Float32Array, corners: number, step: number): Float32Array {
  const width = corners + 4;
  // Softened first, so that creases running across the grid do not saw.
  const softened = (at: number): number =>
    heights[at]! * 0.25 +
    (heights[at - 1]! + heights[at + 1]! + heights[at - width]! + heights[at + width]!) * 0.125 +
    (heights[at - width - 1]! +
      heights[at - width + 1]! +
      heights[at + width - 1]! +
      heights[at + width + 1]!) *
      0.0625;
  const normals = new Float32Array(corners * corners * 3);
  let out = 0;
  for (let row = 0; row < corners; row++)
    for (let column = 0; column < corners; column++) {
      const at = (row + 2) * width + column + 2;
      const dx = (softened(at - 1) - softened(at + 1)) / (2 * step);
      const dz = (softened(at - width) - softened(at + width)) / (2 * step);
      const length = Math.hypot(dx, 1, dz);
      normals[out++] = dx / length;
      normals[out++] = 1 / length;
      normals[out++] = dz / length;
    }
  return normals;
}

/** The same tile through every other corner. */
function thinOut(fine: THREE.BufferGeometry, cells: number): THREE.BufferGeometry {
  const thin = new THREE.BufferGeometry();
  for (const name in fine.attributes) thin.setAttribute(name, fine.attributes[name]!);
  thin.setIndex(gridIndex(cells, 2));
  thin.boundingSphere = fine.boundingSphere;
  return thin;
}

const indexes = new Map<string, THREE.BufferAttribute>();
/** The triangles of a square grid, through every `stride`th corner. Shared by all grids of the same size. */
function gridIndex(cells: number, stride: number): THREE.BufferAttribute {
  const key = `${cells}/${stride}`;
  const made = indexes.get(key);
  if (made) return made;
  const down = (cells + 1) * stride;
  const corners: number[] = [];
  for (let row = 0; row < cells; row += stride)
    for (let column = 0; column < cells; column += stride) {
      const a = row * (cells + 1) + column;
      corners.push(a, a + down, a + stride, a + stride, a + down, a + down + stride);
    }
  const index = new THREE.Uint16BufferAttribute(corners, 1);
  indexes.set(key, index);
  return index;
}
