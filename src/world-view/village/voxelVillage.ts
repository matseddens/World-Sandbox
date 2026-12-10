import * as THREE from 'three'
import type { Point } from '../../contracts/geometry.ts'
import { createRandom, type Random } from '../../contracts/random.ts'
import type { HouseSpec, VillageLayout } from '../layout/village.ts'
import { LAND_HEIGHT } from '../terrain.ts'

const VOXEL = 0.035
const GRAVITY = 2.5
const GROUND_Y = LAND_HEIGHT + VOXEL / 2

const WALL_COLORS = [0xb59a70, 0x9c7a52, 0xc8b48a]
const ROOF_COLORS = [0x9a4a32, 0x6e5a48, 0xa8643a]
const DOOR_COLOR = 0x2e2218
const TRUNK_COLOR = 0x5a4030
const LEAF_COLOR = 0x3f6a3a

interface Voxel {
  position: THREE.Vector3
  color: THREE.Color
  /** Giro de la casa, para que los cubos sigan su grilla. */
  yaw: number
}

interface Debris {
  index: number
  position: THREE.Vector3
  velocity: THREE.Vector3
  rotation: THREE.Euler
  spin: THREE.Vector3
  resting: boolean
}

export interface VoxelVillage {
  group: THREE.Group
  /** Derriba la próxima casa en pie. Devuelve false si ya no queda ninguna. */
  demolishNext(): boolean
  rebuild(): void
  update(deltaSeconds: number): void
  voxelCount: number
}

/**
 * Aldea voxel: casas y árboles hechos de cubos en una sola malla instanciada.
 * La destrucción es solo visual en esta prueba; el daño de edificios vive en la
 * simulación a partir de WS-09.
 */
export function buildVoxelVillage(layout: VillageLayout, seed: number): VoxelVillage {
  const random = createRandom(seed)
  const houseRanges: { house: HouseSpec; start: number; end: number }[] = []
  const voxels: Voxel[] = []

  for (const house of layout.houses) {
    const start = voxels.length
    voxels.push(...houseVoxels(house, random))
    houseRanges.push({ house, start, end: voxels.length })
  }
  for (const tree of layout.trees) voxels.push(...treeVoxels(tree, random))

  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(VOXEL, VOXEL, VOXEL),
    new THREE.MeshLambertMaterial({ flatShading: true }),
    voxels.length,
  )
  const dummy = new THREE.Object3D()
  const writeRest = (index: number) => {
    dummy.position.copy(voxels[index].position)
    dummy.rotation.set(0, voxels[index].yaw, 0)
    dummy.updateMatrix()
    mesh.setMatrixAt(index, dummy.matrix)
  }
  voxels.forEach((voxel, i) => {
    writeRest(i)
    mesh.setColorAt(i, voxel.color)
  })

  const group = new THREE.Group()
  group.add(mesh)

  let debris: Debris[] = []
  let demolished = 0

  return {
    group,
    voxelCount: voxels.length,
    demolishNext() {
      const range = houseRanges[demolished]
      if (!range) return false
      const blast = createRandom(seed + 1000 + demolished)
      const center = new THREE.Vector3(range.house.position.x, LAND_HEIGHT, range.house.position.z)
      for (let i = range.start; i < range.end; i++) {
        const position = voxels[i].position.clone()
        const outward = position.clone().sub(center).setY(0)
        if (outward.lengthSq() < 1e-6) outward.set(blast() - 0.5, 0, blast() - 0.5)
        outward.normalize().multiplyScalar(0.25 + blast() * 0.6)
        debris.push({
          index: i,
          position,
          velocity: new THREE.Vector3(outward.x, 0.5 + blast() * 1.1, outward.z),
          rotation: new THREE.Euler(0, voxels[i].yaw, 0),
          spin: new THREE.Vector3(blast() * 8 - 4, blast() * 8 - 4, blast() * 8 - 4),
          resting: false,
        })
      }
      demolished++
      return true
    },
    rebuild() {
      debris = []
      demolished = 0
      for (let i = 0; i < voxels.length; i++) writeRest(i)
      mesh.instanceMatrix.needsUpdate = true
    },
    update(dt) {
      let moved = false
      for (const piece of debris) {
        if (piece.resting) continue
        piece.velocity.y -= GRAVITY * dt
        piece.position.addScaledVector(piece.velocity, dt)
        piece.rotation.x += piece.spin.x * dt
        piece.rotation.y += piece.spin.y * dt
        piece.rotation.z += piece.spin.z * dt
        if (piece.position.y < GROUND_Y) {
          piece.position.y = GROUND_Y
          piece.velocity.y *= -0.25
          piece.velocity.x *= 0.55
          piece.velocity.z *= 0.55
          piece.spin.multiplyScalar(0.5)
          if (piece.velocity.lengthSq() < 0.002) {
            piece.resting = true
            piece.rotation.set(0, piece.rotation.y, 0)
          }
        }
        dummy.position.copy(piece.position)
        dummy.rotation.copy(piece.rotation)
        dummy.updateMatrix()
        mesh.setMatrixAt(piece.index, dummy.matrix)
        moved = true
      }
      if (moved) mesh.instanceMatrix.needsUpdate = true
    },
  }
}

function jitter(hex: number, random: Random): THREE.Color {
  return new THREE.Color(hex).offsetHSL(0, 0, (random() - 0.5) * 0.08)
}

/** Paredes huecas con puerta y techo escalonado, giradas como la casa. */
function houseVoxels(house: HouseSpec, random: Random): Voxel[] {
  const w = Math.max(4, Math.round(house.width / VOXEL))
  const d = Math.max(4, Math.round(house.depth / VOXEL))
  const h = Math.max(3, Math.round(house.wallHeight / VOXEL))
  const wall = WALL_COLORS[house.variant % WALL_COLORS.length]
  const roof = ROOF_COLORS[house.variant % ROOF_COLORS.length]
  const cos = Math.cos(house.rotation)
  const sin = Math.sin(house.rotation)
  const result: Voxel[] = []

  const add = (gx: number, gy: number, gz: number, color: THREE.Color) => {
    // Coordenadas locales centradas en la casa; +z local es el frente.
    const lx = (gx - (w - 1) / 2) * VOXEL
    const lz = (gz - (d - 1) / 2) * VOXEL
    result.push({
      position: new THREE.Vector3(
        house.position.x + lx * cos + lz * sin,
        GROUND_Y + gy * VOXEL,
        house.position.z - lx * sin + lz * cos,
      ),
      color,
      yaw: house.rotation,
    })
  }

  const doorX = Math.floor(w / 2)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      for (let z = 0; z < d; z++) {
        const shell = x === 0 || x === w - 1 || z === 0 || z === d - 1
        if (!shell) continue
        const isDoor = z === d - 1 && y < 2 && (x === doorX || x === doorX - 1)
        add(x, y, z, isDoor ? new THREE.Color(DOOR_COLOR) : jitter(wall, random))
      }
    }
  }

  // Techo: capas cada vez más chicas, con un vóxel de alero en la primera.
  for (let k = 0; ; k++) {
    const x0 = -1 + k
    const x1 = w - k
    const z0 = -1 + k
    const z1 = d - k
    if (x0 > x1 || z0 > z1) break
    for (let x = x0; x <= x1; x++) {
      for (let z = z0; z <= z1; z++) {
        const ring = x === x0 || x === x1 || z === z0 || z === z1
        if (ring || x0 + 1 >= x1 || z0 + 1 >= z1) add(x, h + k, z, jitter(roof, random))
      }
    }
  }
  return result
}

function treeVoxels(tree: Point, random: Random): Voxel[] {
  const result: Voxel[] = []
  const at = (dx: number, dy: number, dz: number, hex: number) =>
    result.push({
      position: new THREE.Vector3(tree.x + dx * VOXEL, GROUND_Y + dy * VOXEL, tree.z + dz * VOXEL),
      color: jitter(hex, random),
      yaw: 0,
    })
  at(0, 0, 0, TRUNK_COLOR)
  at(0, 1, 0, TRUNK_COLOR)
  for (let y = 2; y <= 3; y++) {
    for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) at(x, y, z, LEAF_COLOR)
  }
  at(0, 4, 0, LEAF_COLOR)
  return result
}
