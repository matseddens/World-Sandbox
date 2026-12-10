import type { Point } from '../../contracts/geometry.ts'
import { createRandom, deriveSeed } from '../../contracts/random.ts'
import type { VillageSite } from '../../contracts/village.ts'
import { scatterPoints } from './scatter.ts'

export interface HouseSpec {
  id: string
  position: Point
  /** Giro en radianes alrededor del eje vertical. */
  rotation: number
  width: number
  depth: number
  wallHeight: number
  roofHeight: number
  /** Índice de paleta o textura. */
  variant: number
}

export interface VillageLayout {
  houses: HouseSpec[]
  trees: Point[]
  /** Puntos por donde caminan los habitantes. */
  walkPoints: Point[]
}

const HOUSE_SPACING = 0.42
const TREE_CLEARANCE = 0.3

/**
 * Distribución de una aldea derivada de la semilla y de la región: la misma
 * semilla da la misma aldea, también después de recargar (BLUEPRINT).
 */
export function layoutVillage(site: VillageSite, regionPolygon: readonly Point[]): VillageLayout {
  const seed = deriveSeed(site.seed, `${site.regionId}:${site.id}`)
  const random = createRandom(seed)

  const houses = scatterPoints({
    seed,
    polygon: regionPolygon,
    center: site.center,
    radius: site.radius,
    count: site.houses,
    minSpacing: HOUSE_SPACING,
  }).map<HouseSpec>((position, index) => ({
    id: `${site.id}-casa-${index}`,
    position,
    rotation: Math.floor(random() * 4) * (Math.PI / 2) + (random() - 0.5) * 0.3,
    width: 0.22 + random() * 0.08,
    depth: 0.2 + random() * 0.08,
    wallHeight: 0.15 + random() * 0.05,
    roofHeight: 0.1 + random() * 0.05,
    variant: Math.floor(random() * 3),
  }))

  const houseZones = houses.map((house) => ({ point: house.position, radius: TREE_CLEARANCE }))

  const trees = scatterPoints({
    seed: seed + 1,
    polygon: regionPolygon,
    center: site.center,
    radius: site.radius * 2.2,
    count: 40,
    minSpacing: 0.18,
    avoid: [...houseZones, { point: site.center, radius: site.radius * 0.6 }],
  })

  const walkPoints = scatterPoints({
    seed: seed + 2,
    polygon: regionPolygon,
    center: site.center,
    radius: site.radius * 0.95,
    count: 16,
    minSpacing: 0.12,
    avoid: houses.map((house) => ({ point: house.position, radius: 0.2 })),
  })

  return { houses, trees, walkPoints }
}
