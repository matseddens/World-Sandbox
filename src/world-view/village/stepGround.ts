import * as THREE from 'three'
import { pointInPolygon, type Point } from '../../contracts/geometry.ts'
import { repeatsPerUnit } from '../art/catalog.ts'
import { withArt } from '../art/loader.ts'
import { levelAt, STEP_HEIGHT, topShade, type StepTerrain } from '../layout/steps.ts'
import { applyVertexSnap, paintEarth, paintGround, pixelTexture } from '../ps1.ts'
import { LAND_HEIGHT } from '../terrain.ts'

/** Separación sobre el suelo del mapa para que las casillas de nivel 0 no parpadeen. */
const LIFT = 0.003

const WALL_FOOT = 0.62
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
export function buildStepGround(terrain: StepTerrain, regionPolygon: readonly Point[]): THREE.Mesh {
  const repeats = repeatsPerUnit(32)
  const tops = new GeometryBuffer()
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
      tops.quad(
        [x0, y, z1],
        [x1, y, z1],
        [x1, y, z0],
        [x0, y, z0],
        [0, 1, 0],
        [x0 * repeats, -z1 * repeats, x1 * repeats, -z0 * repeats],
        uniformShade(topShade(terrain, col, row)),
      )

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

  const geometry = new THREE.BufferGeometry()
  const positions = [...tops.positions, ...sides.positions]
  const normals = [...tops.normals, ...sides.normals]
  const uvs = [...tops.uvs, ...sides.uvs]
  const colors = [...tops.colors, ...sides.colors]
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.addGroup(0, tops.vertexCount, 0)
  geometry.addGroup(tops.vertexCount, sides.vertexCount, 1)

  const grass = withArt(pixelTexture(32, 101, paintGround), 'pasto')
  const earth = withArt(pixelTexture(32, 601, paintEarth), 'tierra')
  return new THREE.Mesh(geometry, [
    applyVertexSnap(new THREE.MeshLambertMaterial({ map: grass, vertexColors: true })),
    applyVertexSnap(new THREE.MeshLambertMaterial({ map: earth, vertexColors: true })),
  ])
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
