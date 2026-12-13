import * as THREE from 'three'
import { PALETTE, type PaletteColor } from '../art/palette.ts'

type Uniforms = Record<string, { value: unknown }>

/** Funciones compartidas por los suelos y el agua pintados por fragmento. */
const SHARED = /* glsl */ `
varying vec3 vWorld;
varying vec3 vWorldNormal;
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise21(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fractal21(vec2 p) {
  return noise21(p) * 0.55 + noise21(p * 2.1 + 7.3) * 0.3 + noise21(p * 4.3 + 1.7) * 0.15;
}
`

export interface PaintOptions {
  /** Distingue el programa compilado de los demás. */
  name: string
  declarations?: string
  /** Escribe el color, lineal, en `paint`. Los colores de la paleta son `c_nombre`. */
  body: string
  uniforms?: Uniforms
  colors: readonly PaletteColor[]
  /** Agregados al sombreador de vértices: atributos y cuerpo. */
  vertex?: { declarations: string; body: string }
}

/** Material con la luz y las sombras de la escena, pero con el color decidido por un fragmento GLSL. */
export function paintedMaterial({ name, declarations = '', body, uniforms = {}, colors, vertex }: PaintOptions): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial()
  const own: Uniforms = { ...uniforms }
  for (const color of colors) own[`c_${color}`] = { value: new THREE.Color(PALETTE[color]) }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, own)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWorld;\nvarying vec3 vWorldNormal;\n${vertex?.declarations ?? ''}`)
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
        ${vertex?.body ?? ''}`,
      )
    const colorDeclarations = colors.map((color) => `uniform vec3 c_${color};`).join('\n')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${SHARED}\n${colorDeclarations}\n${declarations}`)
      .replace('#include <map_fragment>', `{\nvec3 paint = vec3(1.0);\n${body}\ndiffuseColor.rgb = paint;\n}`)
  }
  material.customProgramCacheKey = () => `pintado-${name}`
  // Las texturas propias no cuelgan de `map`: se liberan con el material.
  material.addEventListener('dispose', () => {
    for (const { value } of Object.values(own)) if (value instanceof THREE.Texture) value.dispose()
  })
  return material
}
