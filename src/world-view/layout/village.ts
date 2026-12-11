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

export type TreeKind = 'pino' | 'copa'

export interface TreeSpec {
  position: Point
  kind: TreeKind
  scale: number
  /** Tono de la copa: 0 oscuro, 1 medio, 2 claro. */
  tone: number
}

export interface VillageLayout {
  houses: HouseSpec[]
  /** Plaza de tierra en el centro: las puertas miran hacia ella y los caminos llegan ahí. */
  plaza: { center: Point; radius: number }
  trees: TreeSpec[]
  /** Puntos por donde caminan los habitantes. */
  walkPoints: Point[]
}

// Medidas pensadas contra un personaje de 0,11 de alto: la puerta lo supera y
// las paredes miden unas dos personas.
const HOUSE_SPACING = 0.85
export const TREE_CLEARANCE = 0.55
/** Radio máximo de la plaza; el borde real es irregular y queda adentro. */
export const PLAZA_RADIUS = 0.44
/** Lo que se aparta la puerta de la pared: ahí arranca el camino. */
const DOOR_STEP = 0.16
/** Arboledas: grupos de árboles en lugar de árboles sueltos parejos. */
const GROVES = 7
const GROVE_RADIUS = 0.42
const TREES_PER_GROVE = 8

/**
 * Distribución de una aldea derivada de la semilla y de la región: la misma
 * semilla da la misma aldea, también después de recargar (BLUEPRINT).
 */
export function layoutVillage(site: VillageSite, regionPolygon: readonly Point[]): VillageLayout {
  const seed = deriveSeed(site.seed, `${site.regionId}:${site.id}`)
  const random = createRandom(seed)

  const plaza = { center: site.center, radius: PLAZA_RADIUS }
  const houses = scatterPoints({
    seed,
    polygon: regionPolygon,
    center: site.center,
    radius: site.radius,
    count: site.houses,
    minSpacing: HOUSE_SPACING,
    avoid: [{ point: site.center, radius: PLAZA_RADIUS + 0.32 }],
  }).map<HouseSpec>((position, index) => ({
    id: `${site.id}-casa-${index}`,
    position,
    // La puerta mira a la plaza, en una de las cuatro direcciones de la grilla.
    rotation: facePlaza(position, site.center) + (random() - 0.5) * 0.12,
    width: 0.46 + random() * 0.14,
    depth: 0.4 + random() * 0.12,
    wallHeight: 0.2 + random() * 0.05,
    roofHeight: 0.16 + random() * 0.06,
    variant: Math.floor(random() * 3),
  }))

  const houseZones = houses.map((house) => ({ point: house.position, radius: TREE_CLEARANCE }))

  const treeAvoid = [...houseZones, { point: site.center, radius: site.radius * 0.6 }]
  const groves = scatterPoints({
    seed: seed + 1,
    polygon: regionPolygon,
    center: site.center,
    radius: site.radius * 2.1,
    count: GROVES,
    minSpacing: GROVE_RADIUS * 2.2,
    avoid: [{ point: site.center, radius: site.radius * 1.05 }],
  })
  const trees: TreeSpec[] = []
  groves.forEach((grove, g) => {
    // Cada arboleda es de una especie, con tamaños y tonos mezclados.
    const kind: TreeKind = random() < 0.5 ? 'pino' : 'copa'
    const points = scatterPoints({
      seed: seed + 10 + g,
      polygon: regionPolygon,
      center: grove,
      radius: GROVE_RADIUS,
      count: TREES_PER_GROVE,
      minSpacing: 0.15,
      avoid: [...treeAvoid, ...trees.map((tree) => ({ point: tree.position, radius: 0.15 }))],
    })
    for (const position of points) {
      trees.push({ position, kind, scale: 0.7 + random() * 0.55, tone: Math.floor(random() * 3) })
    }
  })

  const walkPoints = scatterPoints({
    seed: seed + 2,
    polygon: regionPolygon,
    center: site.center,
    radius: site.radius * 0.95,
    count: 16,
    minSpacing: 0.2,
    // Ni en las casas ni en el pozo del centro de la plaza.
    avoid: [...houses.map((house) => ({ point: house.position, radius: 0.42 })), { point: site.center, radius: 0.12 }],
  })

  return { houses, plaza, trees, walkPoints }
}

/** Giro que hace mirar la puerta (el +z local) hacia la plaza, redondeado a 90°. */
function facePlaza(position: Point, plaza: Point): number {
  const angle = Math.atan2(plaza.x - position.x, plaza.z - position.z)
  return Math.round(angle / (Math.PI / 2)) * (Math.PI / 2)
}

/** Punto frente a la puerta de una casa, donde empieza su camino. */
export function doorOf(house: HouseSpec): Point {
  const reach = house.depth / 2 + DOOR_STEP
  return {
    x: house.position.x + Math.sin(house.rotation) * reach,
    z: house.position.z + Math.cos(house.rotation) * reach,
  }
}

/** Indica si un punto cae dentro de la planta de una casa (con un margen). */
export function insideHouse(house: HouseSpec, point: Point, margin = 0): boolean {
  const dx = point.x - house.position.x
  const dz = point.z - house.position.z
  // Rotación inversa al marco local de la casa.
  const cos = Math.cos(house.rotation)
  const sin = Math.sin(house.rotation)
  const localX = dx * cos - dz * sin
  const localZ = dx * sin + dz * cos
  return Math.abs(localX) <= house.width / 2 + margin && Math.abs(localZ) <= house.depth / 2 + margin
}
