/** Ruido determinista en el plano: la misma semilla y el mismo punto dan siempre el mismo valor. */
export type Noise = (x: number, z: number) => number

/** Ruido de valores suave, entre 0 y 1. */
export function createNoise(seed: number): Noise {
  const lattice = (x: number, z: number) => {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263) ^ Math.imul(seed | 0, 1274126177)
    h = Math.imul(h ^ (h >>> 13), 1274126177)
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296
  }
  return (x, z) => {
    const x0 = Math.floor(x)
    const z0 = Math.floor(z)
    const tx = smooth(x - x0)
    const tz = smooth(z - z0)
    const top = lattice(x0, z0) + (lattice(x0 + 1, z0) - lattice(x0, z0)) * tx
    const bottom = lattice(x0, z0 + 1) + (lattice(x0 + 1, z0 + 1) - lattice(x0, z0 + 1)) * tx
    return top + (bottom - top) * tz
  }
}

/** Varias escalas del mismo ruido sumadas, entre 0 y 1. */
export function fractal(noise: Noise, x: number, z: number, octaves: number): number {
  let sum = 0
  let weight = 0.5
  let total = 0
  for (let i = 0; i < octaves; i++) {
    sum += noise(x + i * 17.3, z - i * 9.1) * weight
    total += weight
    weight /= 2
    x *= 2
    z *= 2
  }
  return sum / total
}

/** Ruido con filos, para crestas de montaña: 1 en la cresta, 0 en la hondonada. */
export function ridged(noise: Noise, x: number, z: number, octaves: number): number {
  let sum = 0
  let weight = 0.5
  let total = 0
  for (let i = 0; i < octaves; i++) {
    sum += (1 - Math.abs(noise(x + i * 5.7, z + i * 3.1) * 2 - 1)) * weight
    total += weight
    weight /= 2
    x *= 2.1
    z *= 2.1
  }
  return sum / total
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t)
}

export function smoothstep(from: number, to: number, value: number): number {
  return smooth(Math.min(1, Math.max(0, (value - from) / (to - from))))
}

export function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t
}
