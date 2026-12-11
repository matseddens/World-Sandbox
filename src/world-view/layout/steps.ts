import { pointInPolygon, type Point } from '../../contracts/geometry.ts'
import { createRandom, deriveSeed } from '../../contracts/random.ts'
import type { VillageSite } from '../../contracts/village.ts'
import type { VillageLayout } from './village.ts'

/** Lado de una casilla, en unidades de mundo (unos dos personajes de ancho). */
export const TILE_SIZE = 0.2
/** Alto de un escalón: casi una persona, para que las terrazas se lean desde la cámara. */
export const STEP_HEIGHT = 0.09
export const MAX_LEVEL = 3

/** Cada cuántas casillas hay un punto de ruido; el resto se interpola. */
const NOISE_CELL = 9
/** Margen alrededor de la aldea que cubre la parcela. */
const PATCH_RADIUS_FACTOR = 2.4
/** Distancia del borde en la que el terreno baja hasta el nivel 0. */
const EDGE_FALLOFF = 0.9

/**
 * Terreno local en casillas con alturas enteras, como un mapa táctico. Es una
 * parcela cuadrada alrededor de la aldea: sale de la semilla, la región y la
 * distribución de casas, así que no cambia el contrato del mapa.
 */
export interface StepTerrain {
  /** Esquina noroeste (x y z mínimos) de la parcela. */
  origin: Point
  cols: number
  rows: number
  tile: number
  /** Nivel por casilla, fila por fila (row * cols + col). */
  levels: number[]
}

export function levelAt(terrain: StepTerrain, col: number, row: number): number {
  if (col < 0 || row < 0 || col >= terrain.cols || row >= terrain.rows) return 0
  return terrain.levels[row * terrain.cols + col]
}

export function tileOf(terrain: StepTerrain, point: Point): { col: number; row: number } {
  return {
    col: Math.floor((point.x - terrain.origin.x) / terrain.tile),
    row: Math.floor((point.z - terrain.origin.z) / terrain.tile),
  }
}

/** Altura del suelo sobre el nivel del mapa en un punto. */
export function groundOffsetAt(terrain: StepTerrain, point: Point): number {
  const { col, row } = tileOf(terrain, point)
  return levelAt(terrain, col, row) * STEP_HEIGHT
}

/**
 * Brillo de la cara de arriba de una casilla, para que las terrazas se lean:
 * cada nivel aclara un poco y el pie de una pared más alta queda en sombra.
 */
export function topShade(terrain: StepTerrain, col: number, row: number): number {
  const level = levelAt(terrain, col, row)
  let rise = 0
  for (const [dc, dr] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    rise = Math.max(rise, levelAt(terrain, col + dc, row + dr) - level)
  }
  // El nivel 0 queda en 1: empalma sin borde con el suelo del mapa.
  const height = 1 + level * 0.033
  const occlusion = rise > 0 ? 0.8 - Math.min(rise - 1, 2) * 0.05 : 1
  return height * occlusion
}

export function layoutSteps(site: VillageSite, regionPolygon: readonly Point[], village: VillageLayout): StepTerrain {
  const half = Math.ceil((site.radius * PATCH_RADIUS_FACTOR) / TILE_SIZE)
  const cols = half * 2
  const rows = half * 2
  const origin = { x: site.center.x - half * TILE_SIZE, z: site.center.z - half * TILE_SIZE }
  const tileCenter = (col: number, row: number): Point => ({
    x: origin.x + (col + 0.5) * TILE_SIZE,
    z: origin.z + (row + 0.5) * TILE_SIZE,
  })

  // Ruido de valores en una grilla gruesa, interpolado: lomas suaves que después se escalonan.
  const random = createRandom(deriveSeed(site.seed, `${site.regionId}:${site.id}:terreno`))
  const noiseCols = Math.ceil(cols / NOISE_CELL) + 2
  const noiseRows = Math.ceil(rows / NOISE_CELL) + 2
  const noise = Array.from({ length: noiseCols * noiseRows }, () => random())
  const sample = (col: number, row: number) => {
    const gx = col / NOISE_CELL
    const gz = row / NOISE_CELL
    const x0 = Math.floor(gx)
    const z0 = Math.floor(gz)
    const tx = smooth(gx - x0)
    const tz = smooth(gz - z0)
    const at = (x: number, z: number) => noise[z * noiseCols + x]
    const top = at(x0, z0) + (at(x0 + 1, z0) - at(x0, z0)) * tx
    const bottom = at(x0, z0 + 1) + (at(x0 + 1, z0 + 1) - at(x0, z0 + 1)) * tx
    return top + (bottom - top) * tz
  }

  const levels: number[] = []
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const point = tileCenter(col, row)
      const edgeDistance = Math.min(col, row, cols - 1 - col, rows - 1 - row) * TILE_SIZE
      const falloff = Math.min(1, edgeDistance / EDGE_FALLOFF)
      const inRegion = pointInPolygon(point, regionPolygon)
      const level = inRegion ? Math.floor(sample(col, row) * (MAX_LEVEL + 1) * falloff) : 0
      levels.push(Math.min(MAX_LEVEL, Math.max(0, level)))
    }
  }
  // Dos pasadas de mayoría 3×3: borra casillas sueltas y deja terrazas anchas.
  for (let pass = 0; pass < 2; pass++) majorityFilter(levels, cols, rows)
  const terrain: StepTerrain = { origin, cols, rows, tile: TILE_SIZE, levels }

  // Las casas se apoyan en suelo plano: su huella toma el nivel de su centro.
  // Si toca la huella de una casa anterior, comparte su nivel: quedan terrazas.
  const flattened = new Set<number>()
  // La plaza queda plana, al nivel de su centro; las casas que la tocan lo comparten.
  const plazaTile = tileOf(terrain, village.plaza.center)
  const plazaLevel = levelAt(terrain, plazaTile.col, plazaTile.row)
  for (let row = 1; row < rows - 1; row++) {
    for (let col = 1; col < cols - 1; col++) {
      const point = tileCenter(col, row)
      if (Math.hypot(point.x - village.plaza.center.x, point.z - village.plaza.center.z) > village.plaza.radius + TILE_SIZE) continue
      levels[row * cols + col] = plazaLevel
      flattened.add(row * cols + col)
    }
  }
  for (const house of village.houses) {
    const { col, row } = tileOf(terrain, house.position)
    const reach = Math.ceil((Math.max(house.width, house.depth) * 0.6) / TILE_SIZE) + 1
    const footprint: number[] = []
    for (let r = row - reach; r <= row + reach; r++) {
      for (let c = col - reach; c <= col + reach; c++) {
        if (c < 1 || r < 1 || c >= cols - 1 || r >= rows - 1) continue
        footprint.push(r * cols + c)
      }
    }
    const shared = footprint.find((index) => flattened.has(index))
    const level = shared === undefined ? levelAt(terrain, col, row) : levels[shared]
    for (const index of footprint) {
      if (flattened.has(index) && levels[index] !== level) continue
      levels[index] = level
      flattened.add(index)
    }
  }
  return terrain
}

/** Cada casilla toma el nivel más común entre ella y sus ocho vecinas. El borde no se toca. */
function majorityFilter(levels: number[], cols: number, rows: number) {
  const source = levels.slice()
  for (let row = 1; row < rows - 1; row++) {
    for (let col = 1; col < cols - 1; col++) {
      const counts = new Map<number, number>()
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const level = source[(row + dr) * cols + col + dc]
          counts.set(level, (counts.get(level) ?? 0) + 1)
        }
      }
      let best = source[row * cols + col]
      let bestCount = counts.get(best) ?? 0
      for (const [level, count] of counts) {
        if (count > bestCount) [best, bestCount] = [level, count]
      }
      levels[row * cols + col] = best
    }
  }
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t)
}
