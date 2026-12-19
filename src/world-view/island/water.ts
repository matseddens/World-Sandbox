import * as THREE from 'three'
import { TEXELS_PER_UNIT } from '../art/catalog.ts'
import { PALETTE } from '../art/palette.ts'
import type { GroundMasks } from './ground.ts'
import { paintedMaterial } from './painted.ts'
import { SEA_LEVEL, type River } from './surface.ts'

/** Mar: turquesa en lo bajo, espuma en la orilla y destellos cortos. */
export function buildSea(masks: GroundMasks): THREE.Mesh {
  const material = paintedMaterial({
    name: 'mar',
    declarations: 'uniform sampler2D mWater;\nuniform vec2 maskOrigin, maskSize;',
    body: /* glsl */ `
    const float DENSITY = ${(TEXELS_PER_UNIT / 4).toFixed(3)};
    vec2 cell = floor(vWorld.xz * DENSITY) / DENSITY;
    vec2 maskUv = (cell - maskOrigin) / maskSize;
    float outside = max(max(-maskUv.x, maskUv.x - 1.0), max(-maskUv.y, maskUv.y - 1.0));
    float coast = outside > 0.0 ? -2.0 : (texture2D(mWater, maskUv).r - 0.5) * 4.0;
    float swell = fractal21(cell * vec2(0.9, 2.2));
    float depth = -coast + (swell - 0.5) * 0.5;
    paint = depth < 0.16 ? c_waterLight : depth < 0.5 ? mix(c_waterLight, c_water, 0.6) : depth < 1.15 ? c_water : mix(c_water, c_waterDeep, 0.65);
    if (depth > 1.7) paint = c_waterDeep;
    // Los destellos son de cerca. Se mide por distancia y no por píxel: así se ve igual en toda pantalla.
    float far = smoothstep(7.0, 20.0, distance(cameraPosition, vWorld.xyz));
    // Olas: líneas cortas de espuma que repiten la costa.
    float line = abs(fract(-coast * 3.2 + (fractal21(cell * 2.0) - 0.5) * 1.1) - 0.5);
    if (-coast < 0.55 && line < 0.075 && noise21(cell * 5.0) > 0.42) paint = c_foam;
    if (-coast < 0.05) paint = c_foam;
    if (far < 1.0 && noise21((cell + 211.7) * vec2(5.0, 26.0)) > 0.86 + 0.14 * far && swell > 0.5) paint = mix(paint, c_foam, 0.4);
    `,
    uniforms: { mWater: { value: masks.water }, maskOrigin: { value: masks.origin }, maskSize: { value: masks.size } },
    colors: ['water', 'waterDeep', 'waterLight', 'foam'],
  })
  // Girado un poco: si una unión entre triángulos cae justo sobre una columna de píxeles, se ve una línea clara.
  const sea = new THREE.Mesh(new THREE.CircleGeometry(170, 64).rotateX(-Math.PI / 2).rotateY(0.037), material)
  sea.position.y = SEA_LEVEL
  sea.name = 'mar'
  return sea
}

/** Cinta de agua que baja por el cauce. */
export function buildRivers(rivers: readonly River[]): THREE.Group {
  const group = new THREE.Group()
  const material = paintedMaterial({
    name: 'rio',
    declarations: 'varying vec2 vRiver;',
    vertex: { declarations: 'attribute vec2 river;\nvarying vec2 vRiver;', body: 'vRiver = river;' },
    body: /* glsl */ `
    float across = abs(vRiver.x + (noise21(vec2(vRiver.x * 2.0, vRiver.y * 5.0)) - 0.5) * 0.35);
    paint = across > 0.62 ? mix(c_waterLight, c_water, 0.35) : across > 0.3 ? c_water : mix(c_water, c_waterDeep, 0.6);
    // Reflejos finos a lo largo de la corriente, agrupados donde el agua corre más.
    float lane = floor(vRiver.x * 26.0);
    float glint = hash21(vec2(lane, floor(vRiver.y * 9.0 + hash21(vec2(lane, 3.0)) * 7.0)));
    if (glint > 0.9 && noise21(vec2(vRiver.x * 2.0, vRiver.y * 2.2)) > 0.5) paint = mix(paint, c_foam, 0.75);
    `,
    colors: ['water', 'waterDeep', 'waterLight', 'foam'],
  })
  for (const { line, levels, width } of rivers) {
    const positions: number[] = []
    const river: number[] = []
    const index: number[] = []
    let along = 0
    line.forEach((p, i) => {
      const before = line[Math.max(0, i - 1)]
      const after = line[Math.min(line.length - 1, i + 1)]
      const length = Math.hypot(after.x - before.x, after.z - before.z) || 1
      const nx = -(after.z - before.z) / length
      const nz = (after.x - before.x) / length
      if (i > 0) along += Math.hypot(p.x - before.x, p.z - before.z)
      // Un poco más ancha que el cauce: el borde visible lo corta la orilla.
      const reach = width * 1.45
      for (const side of [1, -1]) {
        positions.push(p.x + nx * reach * side, levels[i], p.z + nz * reach * side)
        river.push(side, along)
      }
      if (i > 0) index.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2, i * 2 + 1, i * 2 - 1)
    })
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(line.flatMap(() => [0, 1, 0, 0, 1, 0]), 3))
    geometry.setAttribute('river', new THREE.Float32BufferAttribute(river, 2))
    geometry.setIndex(index)
    group.add(new THREE.Mesh(geometry, material))
  }
  return group
}

/** Cielo de atardecer en bandas, con nubes largas. Acompaña a la cámara. */
export function buildSky(): THREE.Mesh {
  const color = (value: number) => ({ value: new THREE.Color(value) })
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { haze: color(PALETTE.haze), glow: color(PALETTE.skyGlow), mid: color(PALETTE.skyMid), high: color(PALETTE.skyHigh) },
    vertexShader: 'varying vec3 dir; void main() { dir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec3 dir;
      uniform vec3 haze, glow, mid, high;
      float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec3 d = normalize(dir);
        float y = d.y;
        float turn = atan(d.z, d.x);
        // Tramado entre bandas, en lugar de un degradado liso.
        float dither = mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) * 0.012;
        float t = floor((y + dither) * 46.0) / 46.0;
        vec3 color = mix(haze, glow, smoothstep(0.0, 0.07, t));
        color = mix(color, mid, smoothstep(0.07, 0.22, t));
        color = mix(color, high, smoothstep(0.2, 0.5, t));
        float cloud = n(vec2(turn * 5.0, y * 46.0)) * 0.6 + n(vec2(turn * 13.0, y * 90.0)) * 0.4;
        float band = smoothstep(0.03, 0.1, y) * (1.0 - smoothstep(0.24, 0.42, y));
        if (cloud > 0.62) color = mix(color, glow, 0.5 * band);
        else if (cloud > 0.55) color = mix(color, haze, 0.4 * band);
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }`,
  })
  const sky = new THREE.Mesh(new THREE.SphereGeometry(180, 32, 24), material)
  sky.renderOrder = -1
  sky.frustumCulled = false
  sky.name = 'cielo'
  return sky
}
