import * as THREE from 'three'
import type { Point } from '../../contracts/geometry.ts'
import type { MapWall } from '../../contracts/map.ts'
import { createRandom, hashString } from '../../contracts/random.ts'
import { PALETTE } from '../art/palette.ts'
import { applyVertexSnap } from '../ps1.ts'
import type { IslandSurface } from './surface.ts'

export const WALL_HEIGHT = 0.95
const WALL_WIDTH = 0.3
const BLOCK = { length: 0.15, height: 0.08 }
/** Por encima de esta altura del suelo la montaña hace de muro. */
const ROCK_LINE = 1.1
const TOWER_EVERY = 16
const MIN_RUN = 12
const STONES = [PALETTE.stone, PALETTE.stone, PALETTE.stoneDark, PALETTE.rock, PALETTE.stone, PALETTE.rockLight, PALETTE.earth]

/**
 * El muro, bloque por bloque: hiladas trabadas, piedras de distinto tono que
 * sobresalen un poco, almenas gastadas y torres. Sigue el relieve y termina
 * donde empieza la roca de la montaña.
 */
export function buildWall(wall: MapWall, surface: IslandSurface, groundAt: (point: Point) => number): THREE.Group {
  const random = createRandom(hashString(wall.id))
  const matrices: THREE.Matrix4[] = []
  const tones: number[] = []
  const put = (x: number, y: number, z: number, w: number, h: number, d: number, turn: number, tone?: number) => {
    const rotation = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn)
    matrices.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), rotation, new THREE.Vector3(w, h, d)))
    tones.push(tone ?? STONES[Math.floor(random() * STONES.length)])
  }

  for (let s = 1; s < wall.path.length; s++) {
    const from = wall.path[s - 1]
    const to = wall.path[s]
    const length = Math.hypot(to.x - from.x, to.z - from.z)
    const turn = Math.atan2(to.x - from.x, to.z - from.z)
    const columns = Math.round(length / BLOCK.length)
    const at = (along: number, across: number): Point => ({
      x: from.x + ((to.x - from.x) * along) / length + Math.cos(turn) * across,
      z: from.z + ((to.z - from.z) * along) / length - Math.sin(turn) * across,
    })
    const stands = Array.from({ length: columns }, (_, c) => {
      const center = at((c + 0.5) * BLOCK.length, 0)
      return groundAt(center) <= ROCK_LINE && surface.coastAt(center) >= -0.25
    })
    dropShortRuns(stands)
    for (let c = 0; c < columns; c++) {
      if (!stands[c]) continue
      const along = (c + 0.5) * BLOCK.length
      const center = at(along, 0)
      const ground = groundAt(center)
      const tower = isTower(c)
      // La cima va nivelada por tramos; abajo el muro se hunde en el terreno.
      const level = groundAt(at((Math.floor(c / 4) * 4 + 2) * BLOCK.length, 0))
      const top = Math.round((Math.max(0.1, level, ground - 0.3) + WALL_HEIGHT) / BLOCK.height)
      const crest = top + (tower ? 4 : 0)
      const width = WALL_WIDTH + (tower ? 0.16 : 0)
      const floor = Math.floor((Math.min(groundAt(at(along, 0.2)), groundAt(at(along, -0.2)), ground) - 0.08) / BLOCK.height)
      const rows = crest - floor
      // Relleno oscuro: es la junta que se ve entre las piedras.
      put(center.x, (floor + rows / 2) * BLOCK.height, center.z, width - 0.03, rows * BLOCK.height, BLOCK.length, turn, PALETTE.earthDark)
      for (let r = 0; r < rows; r++) {
        const shift = r % 2 === 0 ? 0 : BLOCK.length / 2
        for (const side of [-1, 1]) {
          const p = at(along + (tower ? 0 : shift), side * (width / 2 - 0.03 + random() * 0.018))
          put(p.x, (floor + r + 0.5) * BLOCK.height, p.z, 0.06, BLOCK.height - 0.012, BLOCK.length - 0.012, turn)
        }
      }
      // Cabeceras: las caras de las torres y las puntas del muro también son de piedra.
      for (const end of [-1, 1]) {
        if (stands[c + end] && isTower(c + end) === tower) continue
        if (stands[c + end] && !tower) continue
        const depth = width / 3
        for (let r = 0; r < rows; r++) {
          for (const across of [-1, 0, 1]) {
            const p = at(along + end * (BLOCK.length / 2 - 0.012 + random() * 0.014), across * depth * 0.96)
            put(p.x, (floor + r + 0.5) * BLOCK.height, p.z, depth - 0.012, BLOCK.height - 0.012, 0.05, turn)
          }
        }
      }
      // Camino de ronda y almenas, con algunas caídas.
      const height = crest * BLOCK.height
      put(center.x, height + 0.01, center.z, width + 0.03, 0.028, BLOCK.length, turn, PALETTE.stone)
      for (const side of [-1, 1]) {
        if (random() < 0.2) continue
        const p = at(along, side * (width / 2 - 0.02))
        put(p.x, height + 0.06, p.z, 0.055, 0.085, BLOCK.length * 0.55, turn)
      }
      // Piedras desprendidas al pie.
      if (random() < 0.3) {
        const p = at(along, (random() < 0.5 ? -1 : 1) * (width / 2 + 0.05 + random() * 0.14))
        const size = 0.04 + random() * 0.05
        put(p.x, groundAt(p) + size * 0.3, p.z, size, size * 0.8, size * 1.3, random() * 3)
      }
    }
  }

  const material = applyVertexSnap(new THREE.MeshLambertMaterial())
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, matrices.length)
  const color = new THREE.Color()
  matrices.forEach((matrix, i) => {
    mesh.setMatrixAt(i, matrix)
    mesh.setColorAt(i, color.setHex(tones[i]).multiplyScalar(0.88 + random() * 0.2))
  })
  mesh.frustumCulled = false
  const group = new THREE.Group()
  group.name = wall.id
  group.add(mesh)
  return group
}

const isTower = (column: number) => column % TOWER_EVERY >= 4 && column % TOWER_EVERY <= 6

/** Un resto de muro aislado del otro lado de la montaña no separa nada: se quita. */
function dropShortRuns(stands: boolean[]) {
  for (let start = 0; start < stands.length; start++) {
    if (!stands[start]) continue
    let end = start
    while (end < stands.length && stands[end]) end++
    if (end - start < MIN_RUN) stands.fill(false, start, end)
    start = end
  }
}
