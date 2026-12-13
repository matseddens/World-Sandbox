import { pointInPolygon, type Point } from '../../contracts/geometry.ts'
import { createRandom } from '../../contracts/random.ts'

export interface ScatterOptions {
  seed: number
  /** Los puntos quedan dentro de este polígono (por ejemplo, la región). */
  polygon: readonly Point[]
  center: Point
  radius: number
  count: number
  minSpacing: number
  /** Zonas donde no puede caer ningún punto. */
  avoid?: readonly { point: Point; radius: number }[]
  /** Condición extra del terreno, por ejemplo lejos del río. */
  accept?: (point: Point) => boolean
}

const ATTEMPTS_PER_POINT = 60

/**
 * Reparte puntos dentro de un círculo y un polígono, con separación mínima.
 * Es determinista: la misma semilla da los mismos puntos. Si no hay lugar,
 * devuelve menos puntos antes que romper la separación.
 */
export function scatterPoints(options: ScatterOptions): Point[] {
  const { polygon, center, radius, count, minSpacing, avoid = [] } = options
  const random = createRandom(options.seed)
  const points: Point[] = []

  for (let attempt = 0; attempt < count * ATTEMPTS_PER_POINT && points.length < count; attempt++) {
    const angle = random() * Math.PI * 2
    const distance = Math.sqrt(random()) * radius
    const candidate = { x: center.x + Math.cos(angle) * distance, z: center.z + Math.sin(angle) * distance }

    if (!pointInPolygon(candidate, polygon)) continue
    if (points.some((p) => Math.hypot(p.x - candidate.x, p.z - candidate.z) < minSpacing)) continue
    if (avoid.some((zone) => Math.hypot(zone.point.x - candidate.x, zone.point.z - candidate.z) < zone.radius)) continue
    if (options.accept && !options.accept(candidate)) continue
    points.push(candidate)
  }

  return points
}
