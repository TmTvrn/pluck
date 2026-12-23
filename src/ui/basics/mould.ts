interface Mould {
  id: string;
  /** How round the edges are. */
  bevel: number;
  height: number;
  /** How far the side drops below the face, and how soft its shadow is. */
  drop: number;
  shadow: number;
}
const MOULDS: readonly Mould[] = [
  { id: 'mould', bevel: 6, height: 9, drop: 8, shadow: 13 },
  { id: 'mould-small', bevel: 2, height: 3.4, drop: 3, shadow: 5 },
];

/** SVG filters that press flat letters into moulded rubber: grained, lit from the upper left, thick below. */
export const MOULD_FILTERS = `<svg class="defs" aria-hidden="true"><defs>${MOULDS.map(filter).join('')}</defs></svg>`;

function filter({ id, bevel, height, drop, shadow }: Mould): string {
  return `
<filter id="${id}" x="-12%" y="-14%" width="124%" height="140%" color-interpolation-filters="sRGB">
  <feGaussianBlur in="SourceAlpha" stdDeviation="${bevel}" result="bevel"/>
  <feTurbulence type="fractalNoise" baseFrequency=".75" numOctaves="2" seed="4" result="noise"/>
  <feColorMatrix in="noise" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  .1 .1 0 0 0" result="grain"/>
  <feComposite in="bevel" in2="grain" operator="arithmetic" k2="1" k3=".55" result="relief"/>
  <feDiffuseLighting in="relief" surfaceScale="${height}" diffuseConstant="1.18" lighting-color="#fff" result="light">
    <feDistantLight azimuth="236" elevation="54"/>
  </feDiffuseLighting>
  <feComposite in="SourceGraphic" in2="light" operator="arithmetic" k1="1.06" k2=".06" result="lit"/>
  <feComposite in="lit" in2="SourceAlpha" operator="in" result="face"/>

  <feOffset in="SourceAlpha" dy="${drop}" result="dropped"/>
  <feMorphology in="dropped" operator="dilate" radius=".6" result="outline"/>
  <feFlood flood-color="#1a0828" flood-opacity=".92"/>
  <feComposite in2="outline" operator="in" result="side"/>

  <feGaussianBlur in="outline" stdDeviation="${shadow}" result="blurred"/>
  <feOffset in="blurred" dy="${drop}" result="cast"/>
  <feColorMatrix in="cast" values="0 0 0 0 .06  0 0 0 0 .02  0 0 0 0 .1  0 0 0 .5 0" result="shade"/>

  <feMerge><feMergeNode in="shade"/><feMergeNode in="side"/><feMergeNode in="face"/></feMerge>
</filter>`;
}
