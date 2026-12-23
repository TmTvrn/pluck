import * as THREE from 'three';
import type { LandId } from '../../../model/index.ts';
import type { Surface } from '../../../theme/index.ts';

/** A Hold's rubber, from its best-lit side to its insides. */
export interface Skin {
  main: THREE.Color;
  alt: THREE.Color;
  dark: THREE.Color;
  pale: THREE.Color;
  /** Under the skin. */
  raw: THREE.Color;
  surface: Surface;
  scale: number;
  glow: string;
}

type SkinHues = Record<'main' | 'alt' | 'dark' | 'pale' | 'raw' | 'glow', string>;

const skin = (surface: Surface, scale: number, hues: SkinHues): Skin => ({
  main: new THREE.Color(hues.main),
  alt: new THREE.Color(hues.alt),
  dark: new THREE.Color(hues.dark),
  pale: new THREE.Color(hues.pale),
  raw: new THREE.Color(hues.raw),
  surface,
  scale,
  glow: hues.glow,
});

export const LAND_SKIN: Record<LandId, Skin> = {
  suede: skin('hide', 0.42, {
    main: '#3fa79c',
    alt: '#2e8389',
    dark: '#174a5a',
    pale: '#93dcb6',
    raw: '#ff6d5e',
    glow: '#c8ffb0',
  }),
  gill: skin('rubber', 0.4, {
    main: '#eda257',
    alt: '#d5794a',
    dark: '#8a3b48',
    pale: '#ffd694',
    raw: '#e2466f',
    glow: '#ffe9a0',
  }),
  pith: skin('pores', 0.42, {
    main: '#f28d78',
    alt: '#df6470',
    dark: '#8e2c50',
    pale: '#ffc7a8',
    raw: '#a5184a',
    glow: '#ffd6b8',
  }),
  marrow: skin('glaze', 0.4, {
    main: '#e7c79d',
    alt: '#c98f72',
    dark: '#7c2f34',
    pale: '#fbe6c8',
    raw: '#d11f38',
    glow: '#ffe2c0',
  }),
  tendon: skin('weave', 0.55, {
    main: '#c78bd6',
    alt: '#9c62be',
    dark: '#4d3278',
    pale: '#efc6f0',
    raw: '#ff8552',
    glow: '#ffd8f5',
  }),
  plaster: skin('plaster', 0.4, {
    main: '#efebe5',
    alt: '#dcd7d2',
    dark: '#a49fa6',
    pale: '#ffffff',
    raw: '#ff7f8e',
    glow: '#ffffff',
  }),
};
