/**
 * Azar determinista. Todo lo que varía entre corridas sale de una semilla,
 * así la misma semilla reproduce el mismo mundo (BLUEPRINT).
 */
export type Random = () => number

/**
 * Un paso del generador mulberry32: devuelve un valor en [0, 1) y el estado
 * siguiente. El estado es un entero de 32 bits, así puede guardarse dentro del
 * estado de la simulación y la partida sigue igual después de recargar.
 */
export function nextRandom(state: number): { value: number; state: number } {
  const next = (state + 0x6d2b79f5) >>> 0
  let t = next
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return { value: ((t ^ (t >>> 14)) >>> 0) / 4294967296, state: next }
}

/** Generador mulberry32: rápido, de 32 bits, con valores en [0, 1). */
export function createRandom(seed: number): Random {
  let state = seed >>> 0
  return () => {
    const step = nextRandom(state)
    state = step.state
    return step.value
  }
}

/** Hash FNV-1a de 32 bits. */
export function hashString(text: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

/** Semilla derivada para una parte del mundo, por ejemplo una región: `deriveSeed(seed, regionId)`. */
export function deriveSeed(seed: number, key: string): number {
  return hashString(`${seed >>> 0}:${key}`)
}
