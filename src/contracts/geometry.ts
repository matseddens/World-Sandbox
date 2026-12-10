/**
 * Coordenadas compartidas del mundo.
 *
 * Terreno, edificios, entidades y selección usan la misma unidad de mundo
 * sobre el plano horizontal: `x` crece hacia el este y `z` hacia el sur.
 * La altura (y) la decide cada vista; la simulación solo usa el plano.
 */
export interface Point {
  x: number
  z: number
}

/** Indica si un punto cae dentro de un polígono simple (convexo o cóncavo). */
export function pointInPolygon(point: Point, polygon: readonly Point[]): boolean {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]
    const b = polygon[j]
    const crosses = a.z > point.z !== b.z > point.z
    if (crosses && point.x < ((b.x - a.x) * (point.z - a.z)) / (b.z - a.z) + a.x) {
      inside = !inside
    }
  }
  return inside
}
