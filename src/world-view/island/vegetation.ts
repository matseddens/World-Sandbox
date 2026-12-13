import type { Point } from '../../contracts/geometry.ts'
import { createRandom, deriveSeed } from '../../contracts/random.ts'
import type { WorldMap } from '../../contracts/map.ts'
import type { VillageLayout } from '../layout/village.ts'
import { fieldDistance, LANDING_CLEARANCE } from '../layout/village.ts'
import { createNoise, fractal, smoothstep } from './noise.ts'
import { nearestOnLine } from './lines.ts'
import type { IslandSurface } from './surface.ts'

export type PlantKind = 'pino' | 'copa' | 'mata' | 'roca'

export interface PlantSpec {
  position: Point
  kind: PlantKind
  scale: number
  turn: number
  /** Tono de 0 (oscuro) a 1 (claro). */
  tone: number
}

const SPACING = 0.17

/** Densidad del bosque en un punto, de 0 a 1. También oscurece el suelo debajo. */
export function createForest(seed: number): (point: Point) => number {
  const noise = createNoise(deriveSeed(seed, 'bosque'))
  return (p) => smoothstep(0.48, 0.64, fractal(noise, p.x * 0.5 + 9, p.z * 0.5, 3))
}

/**
 * Bosques, arbustos y rocas de toda la isla. Los bosques son manchas con borde,
 * no árboles sueltos parejos, y dejan libre lo que usa la gente.
 */
export function layoutVegetation(
  map: WorldMap,
  surface: IslandSurface,
  forest: (point: Point) => number,
  villages: readonly VillageLayout[],
  seed: number,
): PlantSpec[] {
  const random = createRandom(deriveSeed(seed, 'plantas'))
  const plants: PlantSpec[] = []
  const { minX, maxX, minZ, maxZ } = surface.bounds
  for (let z = minZ; z < maxZ; z += SPACING) {
    for (let x = minX; x < maxX; x += SPACING) {
      const point = { x: x + random() * SPACING * 0.9, z: z + random() * SPACING * 0.9 }
      const [roll, size, turn, tone] = [random(), random(), random() * Math.PI * 2, random()]
      const coast = surface.coastAt(point)
      if (coast < 0.15 || surface.riverAt(point) < 0.05) continue
      if (map.walls.some((wall) => nearestOnLine(wall.path, point).distance < 0.42)) continue
      if (villages.some((village) => occupied(village, point))) continue
      const height = surface.heightAt(point)
      const slope = surface.slopeAt(point)
      // Alrededor de las casas el monte ya se taló: quedan unos pocos árboles.
      const cleared = villages.some(({ plaza, reach }) => Math.hypot(x - plaza.center.x, z - plaza.center.z) < reach)
      const density = cleared ? 0.05 : forest(point)
      const add = (kind: PlantKind, scale: number) => plants.push({ position: point, kind, scale, turn, tone })

      if (height > 1.25 || slope > 1.1) {
        if (roll < 0.1) add('roca', 0.6 + size * 1.5)
        else if (height < 1.7 && slope < 1.3 && roll < 0.3) add('pino', 0.45 + size * 0.35)
        continue
      }
      if (coast > 0.45 && roll < density * 0.9) {
        // Pinos en lo alto, copas redondas en el llano, mezclados en el medio.
        const pine = tone * 0.5 + height * 0.55 > 0.52
        add(pine ? 'pino' : 'copa', 0.65 + size * 0.5)
      } else if (roll > 0.985 && coast > 0.6) add(tone > 0.5 ? 'pino' : 'copa', 0.75 + size * 0.5)
      else if (roll > 0.9) add('mata', 0.5 + size * 0.9)
      else if (roll > 0.885) add('roca', 0.3 + size * 0.5)
    }
  }
  return plants
}

/** Lo que la aldea mantiene despejado: casas, plaza, caminos y campos. */
function occupied(village: VillageLayout, point: Point): boolean {
  const { plaza, houses, paths, fields } = village
  if (Math.hypot(point.x - plaza.center.x, point.z - plaza.center.z) < plaza.radius + 0.1) return true
  if (Math.hypot(point.x - village.landing.x, point.z - village.landing.z) < LANDING_CLEARANCE * 0.8) return true
  if (houses.some((house) => Math.hypot(point.x - house.position.x, point.z - house.position.z) < 0.36)) return true
  if (fields.some((field) => fieldDistance(field, point) < 0.1)) return true
  return paths.some(({ line, width }) => nearestOnLine(line, point).distance < width + 0.07)
}
