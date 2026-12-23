// What round cells and finger bones are made of: cushions, bulbs, teeth and sleeves. White parts take each copy's colour.
import * as THREE from 'three';
import type { ToyPiece } from '../../geometry/index.ts';
import { fuse, lathe } from '../../geometry/index.ts';
import type { Skin, ToyShape } from '../body/index.ts';

/** The radius they are all modelled at. */
export const CELL_MODEL_RADIUS = 27;
const WHITE = '#ffffff';
/** Sides of anything seen from far away. */
const FEW_SIDES = 10;

type Profile = readonly (readonly [radius: number, height: number])[];

/** A round cushion, piped round its waist, with a dimple for a crystal. */
export const cushion = (skin: Skin, piping = skin.pale): ToyShape =>
  nearAndFar(26, (sides) => {
    const body: Profile = [
      [0, 0],
      [22, 0],
      [25.6, 3],
      [27, 8],
      [26, 12.5],
      [22.5, 16.4],
      [18, 17.6],
      [14, 16.6],
      [0, 13.5],
    ];
    return fuse([
      { geometry: turned(body, sides), color: WHITE, surface: skin.surface, tint: true, foot: [0.35, 7] },
      { geometry: hoop(26.2, 2.1, 9.6, sides), color: piping },
    ]);
  });

/** A tall soft bulb with a seat for a crystal. */
export const bulb = (skin: Skin): ToyShape =>
  nearAndFar(28, (sides) => {
    const body: Profile = [
      [0, 0],
      [21, 0],
      [26, 5],
      [27.4, 13],
      [25.4, 22],
      [20, 28.5],
      [15.5, 30],
      [12.6, 28],
      [0, 24],
    ];
    return fuse([
      { geometry: turned(body, sides), color: WHITE, surface: skin.surface, tint: true, foot: [0.4, 9] },
      { geometry: hoop(27, 2.3, 9, sides), color: skin.raw },
    ]);
  });

/** A plain tooth: worn, blunt, set in its own gum. Leans toward +z. */
export const tooth = (skin: Skin): ToyShape =>
  nearAndFar(22, (sides) => {
    const gum: Profile = [
      [0, 0],
      [22, 0],
      [26, 3.5],
      [26.4, 8],
      [22, 13],
      [15, 15],
      [0, 15],
    ];
    const crown: Profile = [
      [14.5, 8],
      [18.5, 17],
      [15, 31],
      [7.6, 47],
      [2.6, 52],
      [0, 52.6],
    ];
    return fuse([
      { geometry: lathe(gum, 0, sides), color: WHITE, surface: skin.surface, tint: true, foot: [0.35, 7] },
      {
        geometry: hardEdged(lathe(crown, 0, 8).scale(1.1, 1, 0.74).rotateX(0.24)),
        color: '#fff0c4',
        surface: 'glaze',
        foot: [0.5, 20],
      },
    ]);
  });

/** A padded sleeve one unit long toward -z, for the bones of fingers. */
export const sleeve = (skin: Skin): ToyShape =>
  nearAndFar(20, (sides) => {
    const padding: Profile = [
      [0, 0],
      [0.5, 0.0],
      [0.84, 0.06],
      [1, 0.2],
      [0.9, 0.36],
      [0.98, 0.5],
      [0.9, 0.64],
      [1, 0.8],
      [0.84, 0.94],
      [0.5, 1],
      [0, 1],
    ];
    const band = (along: number): ToyPiece => ({
      geometry: new THREE.TorusGeometry(0.96, 0.09, hoopSides(sides), sides).translate(0, 0, -along),
      color: skin.raw,
    });
    return fuse([
      {
        geometry: lathe(padding, 0, sides).rotateX(-Math.PI / 2),
        color: WHITE,
        surface: skin.surface,
        tint: true,
      },
      band(0.36),
      band(0.64),
    ]);
  });

const nearAndFar = (sides: number, make: (sides: number) => THREE.BufferGeometry): ToyShape => ({
  near: make(sides),
  far: make(FEW_SIDES),
});

const isCoarse = (sides: number): boolean => sides <= FEW_SIDES;
const hoopSides = (sides: number): number => (isCoarse(sides) ? 3 : 6);

/** Spins a profile, skipping every other corner if it is only for far away. */
const turned = (profile: Profile, sides: number): THREE.BufferGeometry =>
  lathe(
    profile.filter((_, i) => !isCoarse(sides) || i % 2 === 0),
    0,
    sides,
  );

const hoop = (radius: number, thickness: number, height: number, sides: number): THREE.BufferGeometry =>
  new THREE.TorusGeometry(radius, thickness, hoopSides(sides), sides)
    .rotateX(Math.PI / 2)
    .translate(0, height, 0);

function hardEdged(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const split = geometry.toNonIndexed();
  split.computeVertexNormals();
  return split;
}
