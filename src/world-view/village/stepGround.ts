import * as THREE from 'three'
import { pointInPolygon, type Point } from '../../contracts/geometry.ts'
import { repeatsPerUnit } from '../art/catalog.ts'
import { withArt } from '../art/loader.ts'
import type { Cover, GroundCover } from '../layout/groundCover.ts'
import { levelAt, STEP_HEIGHT, topShade, type StepTerrain } from '../layout/steps.ts'
import { applyVertexSnap, paintEarth, paintField, paintGround, paintPath, pixelTexture } from '../ps1.ts'
import { LAND_HEIGHT } from '../terrain.ts'

/** Separación sobre el suelo del mapa para que las casillas de nivel 0 no parpadeen. */
const LIFT = 0.003

const WALL_FOOT = 0.62
/** Ancho de la franja: entre una y una persona y media. */
const PATH_WIDTH_MIN = 0.075
const PATH_WIDTH_RANGE = 0.04

/** Ancho de la franja en una casilla, fijo para cada casilla. */
function pathWidth(index: number): number {
  const hash = Math.sin(index * 12.9898) * 43758.5453
  return PATH_WIDTH_MIN + (hash - Math.floor(hash)) * PATH_WIDTH_RANGE
}
const WALL_TOP = 0.92

const uniformShade = (shade: number): [number, number, number, number] => [shade, shade, shade, shade]

const NEIGHBORS = [
  { dc: 1, dr: 0 },
  { dc: -1, dr: 0 },
  { dc: 0, dr: 1 },
  { dc: 0, dr: -1 },
] as const

/**
 * Dibuja la parcela de casillas: la cara de arriba de cada casilla con pasto y,
 * donde la vecina está más baja, una pared de tierra del alto del desnivel.
 * Todo va en una sola malla con dos materiales.
 */
export function buildStepGround(terrain: StepTerrain, cover: GroundCover, regionPolygon: readonly Point[]): THREE.Mesh {
  const repeats = repeatsPerUnit(32)
  // Una tanda de caras de arriba por material: pasto, tierra de caminos y plaza, campo.
  const topsByCover: Record<Cover, GeometryBuffer> = { pasto: new GeometryBuffer(), camino: new GeometryBuffer(), plaza: new GeometryBuffer(), campo: new GeometryBuffer() }
  const sides = new GeometryBuffer()
  const { origin, tile } = terrain
  const heightOf = (level: number) => LAND_HEIGHT + LIFT + level * STEP_HEIGHT

  for (let row = 0; row < terrain.rows; row++) {
    for (let col = 0; col < terrain.cols; col++) {
      const x0 = origin.x + col * tile
      const z0 = origin.z + row * tile
      const x1 = x0 + tile
      const z1 = z0 + tile
      if (!pointInPolygon({ x: x0 + tile / 2, z: z0 + tile / 2 }, regionPolygon)) continue
      const level = levelAt(terrain, col, row)
      const y = heightOf(level)
      // Las UV siguen la posición en el mundo, igual que el suelo del mapa: el pasto empalma.
      const index = row * terrain.cols + col
      const kind = cover.tiles[index]
      const shade = uniformShade(topShade(terrain, col, row))
      const flat = (buffer: GeometryBuffer, ax: number, az: number, bx: number, bz: number) =>
        buffer.quad(
          [ax, y, bz],
          [bx, y, bz],
          [bx, y, az],
          [ax, y, az],
          [0, 1, 0],
          [ax * repeats, -bz * repeats, bx * repeats, -az * repeats],
          shade,
        )
      if (kind !== 'camino' && cover.links[index] === 0) {
        flat(topsByCover[kind], x0, z0, x1, z1)
      } else {
        // Casilla de camino: se parte en 3 × 3 sin superponer nada (superpuesto,
        // el temblor de vértices hacía titilar la franja). El centro y los
        // brazos hacia donde sigue el camino son tierra; el resto, pasto. Cada
        // casilla tiene su ancho: en el empalme queda un borde irregular.
        const half = pathWidth(index) / 2
        const xs = [x0, x0 + tile / 2 - half, x0 + tile / 2 + half, x1]
        const zs = [z0, z0 + tile / 2 - half, z0 + tile / 2 + half, z1]
        const linked = (bit: number) => (cover.links[index] & bit) !== 0
        for (let j = 0; j < 3; j++) {
          for (let i = 0; i < 3; i++) {
            const dirt =
              (i === 1 && j === 1) ||
              (i === 2 && j === 1 && linked(1)) ||
              (i === 0 && j === 1 && linked(2)) ||
              (i === 1 && j === 2 && linked(4)) ||
              (i === 1 && j === 0 && linked(8))
            flat(dirt ? topsByCover.camino : topsByCover.pasto, xs[i], zs[j], xs[i + 1], zs[j + 1])
          }
        }
      }

      for (const { dc, dr } of NEIGHBORS) {
        const neighbor = levelAt(terrain, col + dc, row + dr)
        if (neighbor >= level) continue
        const low = heightOf(neighbor) - LIFT
        // Borde compartido con la vecina, recorrido de modo que la cara mire hacia ella.
        let a: [number, number]
        let b: [number, number]
        if (dc === 1) [a, b] = [[x1, z1], [x1, z0]]
        else if (dc === -1) [a, b] = [[x0, z0], [x0, z1]]
        else if (dr === 1) [a, b] = [[x0, z1], [x1, z1]]
        else [a, b] = [[x1, z0], [x0, z0]]
        const along = (dc !== 0 ? a[1] : a[0]) * repeats
        const alongEnd = (dc !== 0 ? b[1] : b[0]) * repeats
        sides.quad(
          [a[0], low, a[1]],
          [b[0], low, b[1]],
          [b[0], y, b[1]],
          [a[0], y, a[1]],
          [dc, 0, dr],
          [along, low * repeats, alongEnd, y * repeats],
          // Más oscura abajo, donde la pared se junta con el suelo.
          [WALL_FOOT, WALL_FOOT, WALL_TOP, WALL_TOP],
        )
      }
    }
  }

  const paths = topsByCover.camino.merge(topsByCover.plaza)
  const batches = [topsByCover.pasto, paths, topsByCover.campo, sides]
  const geometry = new THREE.BufferGeometry()
  const positions = batches.flatMap((batch) => batch.positions)
  const normals = batches.flatMap((batch) => batch.normals)
  const uvs = batches.flatMap((batch) => batch.uvs)
  const colors = batches.flatMap((batch) => batch.colors)
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  let start = 0
  batches.forEach((batch, index) => {
    geometry.addGroup(start, batch.vertexCount, index)
    start += batch.vertexCount
  })

  const textures = [
    withArt(pixelTexture(32, 101, paintGround), 'pasto'),
    withArt(pixelTexture(32, 701, paintPath), 'camino'),
    withArt(pixelTexture(32, 801, paintField), 'campo'),
    withArt(pixelTexture(32, 601, paintEarth), 'tierra'),
  ]
  return new THREE.Mesh(
    geometry,
    textures.map((map) => applyVertexSnap(new THREE.MeshLambertMaterial({ map, vertexColors: true }))),
  )
}

/** Junta cuadriláteros como pares de triángulos sin índice. */
class GeometryBuffer {
  positions: number[] = []
  normals: number[] = []
  uvs: number[] = []
  colors: number[] = []

  get vertexCount() {
    return this.positions.length / 3
  }

  merge(other: GeometryBuffer): GeometryBuffer {
    const merged = new GeometryBuffer()
    merged.positions = [...this.positions, ...other.positions]
    merged.normals = [...this.normals, ...other.normals]
    merged.uvs = [...this.uvs, ...other.uvs]
    merged.colors = [...this.colors, ...other.colors]
    return merged
  }

  /**
   * Vértices en orden antihorario visto desde el lado de la normal. UV: [u0, v0, u1, v1].
   * shades: brillo de cada vértice (a, b, c, d), que multiplica la textura.
   */
  quad(
    a: number[],
    b: number[],
    c: number[],
    d: number[],
    normal: readonly number[],
    [u0, v0, u1, v1]: [number, number, number, number],
    shades: [number, number, number, number],
  ) {
    const uv = [
      [u0, v0],
      [u1, v0],
      [u1, v1],
      [u0, v1],
    ]
    for (const i of [0, 1, 2, 0, 2, 3]) {
      this.positions.push(...[a, b, c, d][i])
      this.normals.push(...normal)
      this.uvs.push(...uv[i])
      this.colors.push(shades[i], shades[i], shades[i])
    }
  }
}
