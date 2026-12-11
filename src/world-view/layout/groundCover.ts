import { pointInPolygon, type Point } from '../../contracts/geometry.ts'
import { createRandom, deriveSeed } from '../../contracts/random.ts'
import type { VillageSite } from '../../contracts/village.ts'
import { levelAt, tileOf, type StepTerrain } from './steps.ts'
import { doorOf, insideHouse, type VillageLayout } from './village.ts'

/** Lo que cubre cada casilla de la parcela. */
export type Cover = 'pasto' | 'camino' | 'plaza' | 'campo'

export interface GroundCover {
  /** Una entrada por casilla, en el mismo orden que los niveles del terreno. */
  tiles: Cover[]
  /**
   * Por casilla, hacia qué lados sigue la franja de tierra: suma de los bits de
   * LINK_DIRECTIONS. Lo usan las casillas de camino y las de las casas, donde
   * el camino llega a la puerta. Sirve para dibujar caminos angostos.
   */
  links: number[]
}

/** Los cuatro lados de una casilla, con su bit de enlace y el del lado opuesto. */
export const LINK_DIRECTIONS = [
  { dc: 1, dr: 0, bit: 1, opposite: 2 },
  { dc: -1, dr: 0, bit: 2, opposite: 1 },
  { dc: 0, dr: 1, bit: 4, opposite: 8 },
  { dc: 0, dr: -1, bit: 8, opposite: 4 },
] as const

/** Costo de pisar una casilla nueva, de doblar y de cambiar de nivel. */
const STEP_COST = 1
const TURN_COST = 0.6
const CLIMB_COST = 2.5
/** Pisar un camino que ya existe sale más barato: los caminos se juntan. */
const SHARED_PATH_COST = 0.35
const FIELDS = 3
/** La plaza nunca se achica más que esta parte del radio en ninguna dirección. */
const PLAZA_MIN_REACH = 0.5
const FIELD_ATTEMPTS = 200

const DIRECTIONS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const

/**
 * Cubierta del suelo de la aldea: la plaza, un camino de cada puerta a la plaza
 * y algunos campos sembrados en las afueras. Sale de la semilla, la aldea y el
 * terreno, igual que las alturas.
 */
export function layoutGroundCover(
  site: VillageSite,
  regionPolygon: readonly Point[],
  village: VillageLayout,
  terrain: StepTerrain,
): GroundCover {
  const { cols, rows } = terrain
  const tiles: Cover[] = Array.from({ length: cols * rows }, () => 'pasto')
  const center = (index: number): Point => ({
    x: terrain.origin.x + ((index % cols) + 0.5) * terrain.tile,
    z: terrain.origin.z + (Math.floor(index / cols) + 0.5) * terrain.tile,
  })
  const inside = (index: number) => pointInPolygon(center(index), regionPolygon)
  const underHouse = (index: number) => village.houses.some((house) => insideHouse(house, center(index), 0.02))

  const { plaza } = village
  const reach = plazaShape(site)
  const candidates = new Set<number>()
  for (let index = 0; index < tiles.length; index++) {
    const point = center(index)
    const dx = point.x - plaza.center.x
    const dz = point.z - plaza.center.z
    if (Math.hypot(dx, dz) <= plaza.radius * reach(Math.atan2(dz, dx)) && inside(index) && !underHouse(index)) {
      candidates.add(index)
    }
  }
  // Solo la mancha que toca el centro: la plaza queda de una pieza.
  const centerTile = tileOf(terrain, plaza.center)
  const first = centerTile.row * cols + centerTile.col
  candidates.add(first)
  const queue = [first]
  tiles[first] = 'plaza'
  while (queue.length > 0) {
    const index = queue.shift()!
    const col = index % cols
    for (const next of [index + 1, index - 1, index + cols, index - cols]) {
      if (!candidates.has(next) || tiles[next] === 'plaza' || Math.abs((next % cols) - col) > 1) continue
      tiles[next] = 'plaza'
      queue.push(next)
    }
  }

  const blocked = new Set<number>()
  for (let index = 0; index < tiles.length; index++) if (!inside(index) || underHouse(index)) blocked.add(index)

  // Las casas más cercanas primero: los caminos de las de afuera se suman a los de adentro.
  const houses = [...village.houses].sort(
    (a, b) => Math.hypot(a.position.x - plaza.center.x, a.position.z - plaza.center.z) - Math.hypot(b.position.x - plaza.center.x, b.position.z - plaza.center.z),
  )
  const links: number[] = Array.from({ length: cols * rows }, () => 0)
  const link = (from: number, to: number) => {
    const direction = LINK_DIRECTIONS.find(({ dc, dr }) => from + dr * cols + dc === to && Math.abs((to % cols) - (from % cols)) <= 1)
    if (!direction) return
    if (tiles[from] === 'camino') links[from] |= direction.bit
    if (tiles[to] === 'camino') links[to] |= direction.opposite
  }
  for (const house of houses) {
    const door = doorOf(house)
    const { col, row } = tileOf(terrain, door)
    const path = cheapestPath(terrain, tiles, blocked, row * cols + col)
    for (const index of path) if (tiles[index] === 'pasto') tiles[index] = 'camino'
    for (let i = 1; i < path.length; i++) link(path[i - 1], path[i])
    // La franja llega hasta la puerta: un enlace hacia la casa.
    const start = path[0]
    if (start !== undefined && tiles[start] === 'camino') {
      const toHouse = { x: house.position.x - door.x, z: house.position.z - door.z }
      const alongX = Math.abs(toHouse.x) > Math.abs(toHouse.z)
      const direction = LINK_DIRECTIONS.find(({ dc, dr }) => (dc !== 0) === alongX && dc * toHouse.x + dr * toHouse.z > 0)
      if (direction) {
        links[start] |= direction.bit
        // La casilla de la casa también lleva el tramo, para que la tierra llegue
        // hasta la pared (el resto de esa casilla queda debajo de la casa).
        links[start + direction.dr * cols + direction.dc] |= direction.opposite
      }
    }
  }

  placeFields(site, village, terrain, tiles, blocked)
  return { tiles, links }
}

/**
 * Borde de la plaza: para cada dirección, qué parte del radio llega a cubrir.
 * Unas pocas ondas suaves la hacen irregular sin que quede con agujeros.
 */
function plazaShape(site: VillageSite): (angle: number) => number {
  const random = createRandom(deriveSeed(site.seed, `${site.regionId}:${site.id}:plaza`))
  const waves = [2, 3, 5].map((frequency) => ({ frequency, size: 0.08 + random() * 0.1, phase: random() * Math.PI * 2 }))
  return (angle) => {
    const wobble = waves.reduce((sum, wave) => sum + wave.size * Math.cos(wave.frequency * angle + wave.phase), 0)
    return Math.min(1, Math.max(PLAZA_MIN_REACH, 0.78 + wobble))
  }
}

export function coverAt(terrain: StepTerrain, cover: GroundCover, point: Point): Cover {
  const { col, row } = tileOf(terrain, point)
  if (col < 0 || row < 0 || col >= terrain.cols || row >= terrain.rows) return 'pasto'
  return cover.tiles[row * terrain.cols + col]
}

/**
 * Camino más barato desde una casilla hasta la plaza, en cuatro direcciones.
 * Doblar y subir escalones cuesta más, así los caminos van derechos y siguen
 * las terrazas.
 */
function cheapestPath(terrain: StepTerrain, tiles: readonly Cover[], blocked: ReadonlySet<number>, start: number): number[] {
  const { cols, rows } = terrain
  if (start < 0 || start >= tiles.length || blocked.has(start)) return []
  // Estado = casilla y dirección de llegada (4 = ninguna, al salir).
  const key = (index: number, dir: number) => index * 5 + dir
  const cost = new Map<number, number>([[key(start, 4), 0]])
  const previous = new Map<number, number>()
  const open = new MinHeap()
  open.push(0, key(start, 4))

  while (open.size > 0) {
    const [current, state] = open.pop()
    if (current > (cost.get(state) ?? Infinity)) continue
    const index = Math.floor(state / 5)
    const dir = state % 5
    if (tiles[index] === 'plaza') {
      const path: number[] = []
      for (let s: number | undefined = state; s !== undefined; s = previous.get(s)) path.push(Math.floor(s / 5))
      return path.reverse()
    }
    const col = index % cols
    const row = Math.floor(index / cols)
    DIRECTIONS.forEach(([dc, dr], next) => {
      const c = col + dc
      const r = row + dr
      if (c < 0 || r < 0 || c >= cols || r >= rows) return
      const neighbor = r * cols + c
      if (blocked.has(neighbor)) return
      const climb = Math.abs(levelAt(terrain, c, r) - levelAt(terrain, col, row))
      const step = tiles[neighbor] === 'camino' ? SHARED_PATH_COST : STEP_COST
      const total = current + step + (dir !== 4 && dir !== next ? TURN_COST : 0) + climb * CLIMB_COST
      const nextState = key(neighbor, next)
      if (total >= (cost.get(nextState) ?? Infinity)) return
      cost.set(nextState, total)
      previous.set(nextState, state)
      open.push(total, nextState)
    })
  }
  return []
}

/** Campos rectangulares en las afueras, sobre suelo plano y libre. */
function placeFields(site: VillageSite, village: VillageLayout, terrain: StepTerrain, tiles: Cover[], blocked: ReadonlySet<number>) {
  const random = createRandom(deriveSeed(site.seed, `${site.regionId}:${site.id}:campos`))
  const { cols, rows } = terrain
  const centerCol = tileOf(terrain, village.plaza.center).col
  const centerRow = tileOf(terrain, village.plaza.center).row
  const minRing = (site.radius * 0.9) / terrain.tile
  const maxRing = (site.radius * 1.7) / terrain.tile
  let placed = 0
  for (let attempt = 0; attempt < FIELD_ATTEMPTS && placed < FIELDS; attempt++) {
    const width = 3 + Math.floor(random() * 2)
    const height = 2 + Math.floor(random() * 2)
    const angle = random() * Math.PI * 2
    const ring = minRing + random() * (maxRing - minRing)
    const col0 = Math.round(centerCol + Math.cos(angle) * ring - width / 2)
    const row0 = Math.round(centerRow + Math.sin(angle) * ring - height / 2)
    if (col0 < 1 || row0 < 1 || col0 + width >= cols - 1 || row0 + height >= rows - 1) continue
    const level = levelAt(terrain, col0, row0)
    let free = true
    // Con un margen de una casilla para que no se peguen a caminos ni a otros campos.
    for (let r = row0 - 1; r <= row0 + height && free; r++) {
      for (let c = col0 - 1; c <= col0 + width && free; c++) {
        const index = r * cols + c
        const edge = r === row0 - 1 || r === row0 + height || c === col0 - 1 || c === col0 + width
        if (tiles[index] !== 'pasto' || blocked.has(index)) free = false
        else if (!edge && levelAt(terrain, c, r) !== level) free = false
      }
    }
    if (!free) continue
    for (let r = row0; r < row0 + height; r++) for (let c = col0; c < col0 + width; c++) tiles[r * cols + c] = 'campo'
    placed++
  }
}

/** Cola de prioridad mínima de pares (costo, estado). */
class MinHeap {
  private items: [number, number][] = []

  get size() {
    return this.items.length
  }

  push(priority: number, value: number) {
    const items = this.items
    items.push([priority, value])
    for (let i = items.length - 1; i > 0; ) {
      const parent = (i - 1) >> 1
      if (items[parent][0] <= items[i][0]) break
      ;[items[parent], items[i]] = [items[i], items[parent]]
      i = parent
    }
  }

  pop(): [number, number] {
    const items = this.items
    const top = items[0]
    const last = items.pop()!
    if (items.length > 0) {
      items[0] = last
      for (let i = 0; ; ) {
        const left = i * 2 + 1
        const right = left + 1
        let smallest = i
        if (left < items.length && items[left][0] < items[smallest][0]) smallest = left
        if (right < items.length && items[right][0] < items[smallest][0]) smallest = right
        if (smallest === i) break
        ;[items[smallest], items[i]] = [items[i], items[smallest]]
        i = smallest
      }
    }
    return top
  }
}
