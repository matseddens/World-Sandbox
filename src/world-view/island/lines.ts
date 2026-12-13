import type { Point } from '../../contracts/geometry.ts'

export interface NearestPoint {
  /** Segmento más cercano: va de line[index] a line[index + 1]. */
  index: number
  /** Posición dentro del segmento, de 0 a 1. */
  along: number
  distance: number
  point: Point
}

export function nearestOnLine(line: readonly Point[], p: Point): NearestPoint {
  let best: NearestPoint = { index: 0, along: 0, distance: Infinity, point: line[0] }
  for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i]
    const dx = line[i + 1].x - a.x
    const dz = line[i + 1].z - a.z
    const length2 = dx * dx + dz * dz
    const along = length2 === 0 ? 0 : Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / length2))
    const x = a.x + dx * along
    const z = a.z + dz * along
    const distance = Math.hypot(p.x - x, p.z - z)
    if (distance < best.distance) best = { index: i, along, distance, point: { x, z } }
  }
  return best
}

/** Curva suave que pasa por todos los puntos (Catmull-Rom). */
export function curveThrough(points: readonly Point[], perSegment: number): Point[] {
  const at = (i: number) => points[Math.min(points.length - 1, Math.max(0, i))]
  const result: Point[] = []
  for (let i = 0; i + 1 < points.length; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    const axis = (k: 'x' | 'z', t: number) =>
      0.5 *
      (2 * p1[k] +
        (p2[k] - p0[k]) * t +
        (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t +
        (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t * t * t)
    for (let s = 0; s < perSegment; s++) result.push({ x: axis('x', s / perSegment), z: axis('z', s / perSegment) })
  }
  result.push(points[points.length - 1])
  return result
}
