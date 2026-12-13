import { pointInPolygon, type Point } from '../../contracts/geometry.ts'
import type { LandscapeSpec } from '../../contracts/landscape.ts'
import type { WorldMap } from '../../contracts/map.ts'
import { createNoise, fractal, mix, ridged, smoothstep } from './noise.ts'
import { curveThrough, nearestOnLine } from './lines.ts'

export const SEA_LEVEL = 0
/** Altura de una terraza: casi una persona, como los escalones de un mapa táctico. */
export const TERRACE_HEIGHT = 0.1
const COAST_ROUGHNESS = 1.15
const COAST_CELL = 0.1
/** Más allá de esto del cauce, la distancia exacta al río no le importa a nadie. */
const RIVER_REACH = 0.9

export interface Bounds {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

export interface River {
  line: Point[]
  /** Altura del agua en cada punto de la línea: nunca sube hacia el mar. */
  levels: number[]
  width: number
}

/** Suelo apoyado a nivel, por ejemplo debajo de una casa. */
export interface Pad {
  point: Point
  radius: number
}

/**
 * La isla como una sola superficie continua. Sale del contorno de las regiones
 * del mapa y de la geografía del escenario; no agrega nada al contrato del mapa.
 */
export interface IslandSurface {
  bounds: Bounds
  rivers: River[]
  /** Distancia a la costa: positiva en tierra, negativa en el mar. */
  coastAt(point: Point): number
  /** Distancia al borde del cauce más cercano: negativa adentro del río, infinita si está lejos. */
  riverAt(point: Point): number
  heightAt(point: Point): number
  slopeAt(point: Point): number
}

export function createIslandSurface(map: WorldMap, landscape: LandscapeSpec): IslandSurface {
  const outline = coastEdges(map)
  const coastNoise = createNoise(landscape.seed + 1)
  const hillNoise = createNoise(landscape.seed + 2)
  const rockNoise = createNoise(landscape.seed + 3)
  const shoreNoise = createNoise(landscape.seed + 4)

  const xs = outline.flatMap(([a, b]) => [a.x, b.x])
  const zs = outline.flatMap(([a, b]) => [a.z, b.z])
  const bounds = { minX: Math.min(...xs) - 2, maxX: Math.max(...xs) + 2, minZ: Math.min(...zs) - 2, maxZ: Math.max(...zs) + 2 }

  const measureCoast = (point: Point): number => {
    let distance = Infinity
    for (const [a, b] of outline) distance = Math.min(distance, distanceToSegment(point, a, b))
    const inland = map.regions.some((region) => pointInPolygon(point, region.polygon))
    // El contorno del mapa es recto; el ruido le abre bahías y puntas.
    const bite = (fractal(coastNoise, point.x * 0.55, point.z * 0.55, 4) - 0.56) * 2 * COAST_ROUGHNESS
    return (inland ? distance : -distance) + bite
  }
  // La costa se consulta cientos de miles de veces: se mide una vez y se interpola.
  const coast = fillGrid(bounds, COAST_CELL, measureCoast)
  const coastAt = (point: Point) => gridHeightAt(coast, point)

  const landHeight = (point: Point): number => {
    const coast = coastAt(point)
    if (coast <= 0) return Math.max(-0.5, coast * 0.5)
    // Playas anchas en unas partes, barrancas en otras.
    const beach = mix(0.2, 0.95, shoreNoise(point.x * 0.5, point.z * 0.5))
    const shore = smoothstep(0, beach, coast) * 0.34 + Math.min(coast, 0.1) * 0.3
    const hills = smoothstep(0.4, 2.4, coast) * fractal(hillNoise, point.x * 0.42, point.z * 0.42, 3) * 0.62
    let height = shore + hills
    let rise = 0
    for (const { summit, height: peak, radius } of landscape.mountains) {
      const warp = (fractal(rockNoise, point.x * 0.8, point.z * 0.8, 2) - 0.5) * 0.45
      const r = Math.hypot(point.x - summit.x, point.z - summit.z) / radius + warp
      const body = Math.pow(Math.max(0, 1 - Math.max(0, r)), 1.75)
      rise = Math.max(rise, peak * body * (0.55 + 0.6 * ridged(rockNoise, point.x * 0.9, point.z * 0.9, 4)))
    }
    height += rise * smoothstep(0, 0.7, coast)
    // Terrazas de borde orgánico en las lomas; en la montaña manda la roca.
    const step = height / TERRACE_HEIGHT
    const terraced = (Math.floor(step) + smoothstep(0.62, 1, step - Math.floor(step))) * TERRACE_HEIGHT
    return mix(terraced, height, Math.max(smoothstep(0.1, 0.5, rise), 1 - smoothstep(0.2, 0.3, height)))
  }

  const rivers = landscape.rivers.map<River>(({ path, width }) => {
    const line = curveThrough(path, 14).map((p) => ({
      x: p.x + (coastNoise(p.x * 1.9, p.z * 1.9) - 0.5) * 0.5,
      z: p.z + (coastNoise(p.z * 1.9 + 40, p.x * 1.9) - 0.5) * 0.5,
    }))
    // El río termina al tocar el mar.
    const mouth = line.findIndex((p) => coastAt(p) < -0.08)
    if (mouth > 1) line.length = mouth
    let level = Infinity
    const levels = line.map((p) => (level = Math.min(level, Math.max(SEA_LEVEL + 0.004, landHeight(p) - 0.05))))
    return { line, levels, width }
  })

  const nearestRiver = (point: Point) => {
    let best = { edge: Infinity, level: 0 }
    for (const river of rivers) {
      if (farFrom(river.line, point)) continue
      const near = nearestOnLine(river.line, point)
      const edge = near.distance - river.width
      if (edge < best.edge) best = { edge, level: mix(river.levels[near.index], river.levels[near.index + 1], near.along) }
    }
    return best
  }

  const heightAt = (point: Point): number => {
    const height = landHeight(point)
    const { edge, level } = nearestRiver(point)
    if (edge > 0.4) return height
    const bank = smoothstep(-0.05, 0.4, edge)
    return Math.min(height, mix(level - 0.05, Math.max(height, level + 0.03), bank))
  }

  const slopeAt = (point: Point): number => {
    const d = 0.08
    const dx = heightAt({ x: point.x + d, z: point.z }) - heightAt({ x: point.x - d, z: point.z })
    const dz = heightAt({ x: point.x, z: point.z + d }) - heightAt({ x: point.x, z: point.z - d })
    return Math.hypot(dx, dz) / (2 * d)
  }

  return { bounds, rivers, coastAt, riverAt: (point) => nearestRiver(point).edge, heightAt, slopeAt }
}

/** Grilla de alturas: la comparten la malla, los edificios y los personajes, así nada flota. */
export interface HeightGrid {
  cols: number
  rows: number
  cell: number
  bounds: Bounds
  heights: Float32Array
}

export function sampleHeights(surface: IslandSurface, cell: number, pads: readonly Pad[]): HeightGrid {
  const levels = pads.map((pad) => ({ ...pad, level: surface.heightAt(pad.point) }))
  return fillGrid(surface.bounds, cell, (point) => {
    const height = surface.heightAt(point)
    let weight = 0
    let sum = 0
    let strongest = 0
    for (const pad of levels) {
      const distance = Math.hypot(point.x - pad.point.x, point.z - pad.point.z)
      const w = 1 - smoothstep(pad.radius, pad.radius + 0.18, distance)
      if (w <= 0) continue
      weight += w * w
      sum += pad.level * w * w
      strongest = Math.max(strongest, w)
    }
    return weight > 0 ? mix(height, sum / weight, strongest) : height
  })
}

function fillGrid(bounds: Bounds, cell: number, measure: (point: Point) => number): HeightGrid {
  const cols = Math.ceil((bounds.maxX - bounds.minX) / cell) + 1
  const rows = Math.ceil((bounds.maxZ - bounds.minZ) / cell) + 1
  const heights = new Float32Array(cols * rows)
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      heights[row * cols + col] = measure({ x: bounds.minX + col * cell, z: bounds.minZ + row * cell })
    }
  }
  return { cols, rows, cell, bounds, heights }
}

/** Descarte rápido: mira uno de cada ocho puntos de la línea. */
function farFrom(line: readonly Point[], p: Point): boolean {
  for (let i = 0; i < line.length; i += 8) {
    if (Math.hypot(line[i].x - p.x, line[i].z - p.z) < RIVER_REACH * 2) return false
  }
  return true
}

export function gridHeightAt(grid: HeightGrid, point: Point): number {
  const gx = Math.min(grid.cols - 1.001, Math.max(0, (point.x - grid.bounds.minX) / grid.cell))
  const gz = Math.min(grid.rows - 1.001, Math.max(0, (point.z - grid.bounds.minZ) / grid.cell))
  const col = Math.floor(gx)
  const row = Math.floor(gz)
  const at = (c: number, r: number) => grid.heights[r * grid.cols + c]
  return mix(mix(at(col, row), at(col + 1, row), gx - col), mix(at(col, row + 1), at(col + 1, row + 1), gx - col), gz - row)
}

/** Lados de región que no comparte ninguna vecina: el contorno de la isla. */
function coastEdges(map: WorldMap): [Point, Point][] {
  const key = (a: Point, b: Point) => [`${a.x},${a.z}`, `${b.x},${b.z}`].sort().join('|')
  const edges = new Map<string, { edge: [Point, Point]; count: number }>()
  for (const { polygon } of map.regions) {
    polygon.forEach((a, i) => {
      const b = polygon[(i + 1) % polygon.length]
      const entry = edges.get(key(a, b))
      if (entry) entry.count++
      else edges.set(key(a, b), { edge: [a, b], count: 1 })
    })
  }
  return [...edges.values()].filter(({ count }) => count === 1).map(({ edge }) => edge)
}

function distanceToSegment(p: Point, a: Point, b: Point): number {
  return nearestOnLine([a, b], p).distance
}
