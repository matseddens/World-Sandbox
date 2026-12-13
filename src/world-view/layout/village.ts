import type { Point } from '../../contracts/geometry.ts'
import { createRandom, deriveSeed, type Random } from '../../contracts/random.ts'
import type { VillageSite } from '../../contracts/village.ts'
import { curveThrough, nearestOnLine } from '../island/lines.ts'
import type { IslandSurface, Pad } from '../island/surface.ts'
import { scatterPoints } from './scatter.ts'

export interface HouseSpec {
  id: string
  position: Point
  /** Giro en radianes alrededor del eje vertical: la puerta es el +z local. */
  rotation: number
  width: number
  depth: number
  wallHeight: number
  roofHeight: number
  /** Índice de textura. */
  variant: number
}

export interface PathSpec {
  line: Point[]
  width: number
}

export interface FieldSpec {
  center: Point
  rotation: number
  width: number
  depth: number
}

export interface VillageLayout {
  houses: HouseSpec[]
  /** Plaza de tierra: las puertas miran hacia ella y los caminos llegan ahí. */
  plaza: { center: Point; radius: number }
  /** Hasta dónde llega lo habitado, desde la plaza. */
  reach: number
  paths: PathSpec[]
  fields: FieldSpec[]
  landing: Point
  /** Recorridos a pie desde la plaza hasta cada puerta, siempre por los caminos. */
  walks: Point[][]
}

export const PLAZA_RADIUS = 0.36
const HOUSE_SPACING = 0.68
const FIELDS = 5
const DOOR_STEP = 0.1
/** Lugar libre alrededor del barco. */
export const LANDING_CLEARANCE = 0.85
const MAX_SLOPE = 0.3

/** Distribución de una aldea: la misma semilla sobre el mismo terreno da la misma aldea. */
export function layoutVillage(site: VillageSite, regionPolygon: readonly Point[], surface: IslandSurface): VillageLayout {
  const seed = deriveSeed(site.seed, `${site.regionId}:${site.id}`)
  const random = createRandom(seed)
  const plaza = { center: site.center, radius: PLAZA_RADIUS }
  const buildable = (point: Point) => surface.riverAt(point) > 0.3 && surface.coastAt(point) > 0.6

  const houses = scatterPoints({
    seed,
    polygon: regionPolygon,
    center: site.center,
    radius: site.radius,
    count: site.houses,
    minSpacing: HOUSE_SPACING,
    avoid: [{ point: site.center, radius: PLAZA_RADIUS + 0.34 }],
    accept: buildable,
  }).map<HouseSpec>((position, index) => ({
    id: `${site.id}-casa-${index}`,
    position,
    // Miran hacia la plaza sin alinearse entre sí.
    rotation: Math.atan2(site.center.x - position.x, site.center.z - position.z) + (random() - 0.5) * 0.7,
    width: site.style === 'larga' ? 0.25 + random() * 0.04 : 0.3 + random() * 0.06,
    depth: site.style === 'larga' ? 0.34 + random() * 0.14 : 0.32,
    wallHeight: site.style === 'larga' ? 0.1 + random() * 0.02 : 0.13 + random() * 0.03,
    roofHeight: site.style === 'larga' ? 0.17 + random() * 0.05 : 0.2 + random() * 0.05,
    variant: Math.floor(random() * 3),
  }))

  const { paths, walks } = layoutPaths(site, houses, random)
  const fields = layoutFields(site, houses, paths, surface, random)
  return { houses, plaza, reach: site.radius + 0.15, paths, fields, landing: site.landing, walks }
}

/** Suelo nivelado que necesita la aldea. */
export function villagePads(layout: VillageLayout): Pad[] {
  return [
    { point: layout.plaza.center, radius: layout.plaza.radius + 0.05 },
    ...layout.houses.map((house) => ({ point: house.position, radius: Math.max(house.width, house.depth) * 0.6 })),
    ...layout.fields.map((field) => ({ point: field.center, radius: Math.hypot(field.width, field.depth) / 2 })),
  ]
}

/**
 * Caminos como los hace la gente: cada casa busca el camino más cercano que ya
 * existe y se suma con una curva, así las huellas se juntan al ir a la plaza.
 */
function layoutPaths(site: VillageSite, houses: readonly HouseSpec[], random: Random): { paths: PathSpec[]; walks: Point[][] } {
  const center = site.center
  const distance = (p: Point) => Math.hypot(p.x - center.x, p.z - center.z)
  const paths: PathSpec[] = []
  /** Por cada camino, el recorrido completo desde su comienzo hasta la plaza. */
  const toPlaza: Point[][] = []

  const join = (from: Point, width: number, owner?: HouseSpec) => {
    const goals = [{ point: center, rest: [center], cost: distance(from) }]
    toPlaza.forEach((route) => {
      const near = nearestOnLine(route, from)
      // Solo conviene un camino ajeno si de verdad acorta.
      goals.push({ point: near.point, rest: [near.point, ...route.slice(near.index + 1)], cost: near.distance * 1.35 })
    })
    goals.sort((a, b) => a.cost - b.cost)
    for (const goal of goals) {
      for (let attempt = 0; attempt < 14; attempt++) {
        const dx = goal.point.x - from.x
        const dz = goal.point.z - from.z
        const bend = (random() - 0.5) * (0.35 + attempt * 0.12)
        const middle = { x: from.x + dx * 0.5 - dz * bend, z: from.z + dz * 0.5 + dx * bend }
        const line = curveThrough([from, middle, goal.point], 10)
        const crosses = line.some((p) => houses.some((house) => house !== owner && insideHouse(house, p, 0.05)))
        const self = owner && line.slice(1).some((p) => insideHouse(owner, p, 0.01))
        if (crosses || self) continue
        paths.push({ line, width })
        toPlaza.push([...line, ...goal.rest.slice(1)])
        return
      }
    }
  }

  const ordered = [...houses].sort((a, b) => distance(a.position) - distance(b.position))
  // Primero la huella grande: del desembarco a la plaza.
  join(site.landing, 0.065)
  for (const house of ordered) join(doorOf(house), 0.032 + random() * 0.012, house)
  return { paths, walks: toPlaza.slice(1).map((route) => [...route].reverse()) }
}

function layoutFields(
  site: VillageSite,
  houses: readonly HouseSpec[],
  paths: readonly PathSpec[],
  surface: IslandSurface,
  random: Random,
): FieldSpec[] {
  const fields: FieldSpec[] = []
  for (let attempt = 0; attempt < 900 && fields.length < FIELDS; attempt++) {
    const angle = random() * Math.PI * 2
    const ring = site.radius * (0.75 + random() * 0.95)
    const field: FieldSpec = {
      center: { x: site.center.x + Math.cos(angle) * ring, z: site.center.z + Math.sin(angle) * ring },
      rotation: random() * Math.PI,
      width: 0.6 + random() * 0.45,
      depth: 0.4 + random() * 0.25,
    }
    const reach = Math.hypot(field.width, field.depth) / 2
    if (houses.some((house) => Math.hypot(house.position.x - field.center.x, house.position.z - field.center.z) < reach + 0.2)) continue
    if (Math.hypot(site.landing.x - field.center.x, site.landing.z - field.center.z) < LANDING_CLEARANCE + reach) continue
    if (fields.some((other) => Math.hypot(other.center.x - field.center.x, other.center.z - field.center.z) < reach * 2)) continue
    const corners = fieldCorners(field, 0.05)
    if (corners.some((p) => surface.riverAt(p) < 0.15 || surface.coastAt(p) < 0.5 || surface.slopeAt(p) > MAX_SLOPE * 2)) continue
    if (paths.some(({ line, width }) => line.some((p) => fieldDistance(field, p) < width + 0.03))) continue
    fields.push(field)
  }
  return fields
}

export function fieldCorners(field: FieldSpec, margin = 0): Point[] {
  const cos = Math.cos(field.rotation)
  const sin = Math.sin(field.rotation)
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([sx, sz]) => {
    const x = sx * (field.width / 2 + margin)
    const z = sz * (field.depth / 2 + margin)
    return { x: field.center.x + x * cos + z * sin, z: field.center.z - x * sin + z * cos }
  })
}

/** Distancia al borde de un campo: negativa adentro. */
export function fieldDistance(field: FieldSpec, point: Point): number {
  const dx = point.x - field.center.x
  const dz = point.z - field.center.z
  const cos = Math.cos(field.rotation)
  const sin = Math.sin(field.rotation)
  return Math.max(Math.abs(dx * cos - dz * sin) - field.width / 2, Math.abs(dx * sin + dz * cos) - field.depth / 2)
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
