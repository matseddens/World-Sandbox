import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Point } from '../../contracts/geometry.ts'
import { withArt } from '../art/loader.ts'
import { PALETTE } from '../art/palette.ts'
import { applyVertexSnap, paintLeaves, pixelTexture } from '../ps1.ts'
import type { PlantKind, PlantSpec } from './vegetation.ts'

/** Lado de una tanda de vegetación. */
const CHUNK = 3

/** Del tono oscuro al claro de cada especie. */
const SHADES: Record<PlantKind, [number, number]> = {
  pino: [PALETTE.leafDark, PALETTE.leaf],
  copa: [PALETTE.leaf, PALETTE.leafLight],
  mata: [PALETTE.leaf, PALETTE.grassLight],
  roca: [PALETTE.rockDark, PALETTE.rockLight],
}

/** Pino de tres faldas, la de abajo más ancha. Alto total cerca de 0,42. */
function pine(): THREE.BufferGeometry {
  return merge([
    new THREE.ConeGeometry(0.105, 0.17, 7).translate(0, 0.155, 0),
    new THREE.ConeGeometry(0.082, 0.16, 7).rotateY(0.4).translate(0, 0.25, 0),
    new THREE.ConeGeometry(0.055, 0.14, 7).rotateY(0.9).translate(0, 0.35, 0),
  ])
}

/** Copa de tres bolas desparejas. */
function crown(): THREE.BufferGeometry {
  return merge([
    new THREE.IcosahedronGeometry(0.1, 1).scale(1, 0.85, 1).translate(0, 0.24, 0),
    new THREE.IcosahedronGeometry(0.076, 0).translate(0.07, 0.195, 0.035),
    new THREE.IcosahedronGeometry(0.07, 0).translate(-0.065, 0.2, -0.03),
  ])
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  return mergeGeometries(parts.map((part) => (part.index ? part.toNonIndexed() : part)))
}

interface Shape {
  geometry: THREE.BufferGeometry
  material: THREE.Material
  trunk?: THREE.BufferGeometry
}

/** Toda la vegetación, instanciada por especie. */
export function buildPlants(plants: readonly PlantSpec[], groundAt: (point: Point) => number): THREE.Group {
  const group = new THREE.Group()
  const leaves = applyVertexSnap(new THREE.MeshLambertMaterial({ map: withArt(pixelTexture(16, 500, paintLeaves), 'hojas'), flatShading: true }))
  const stone = applyVertexSnap(new THREE.MeshLambertMaterial({ flatShading: true }))
  const bark = applyVertexSnap(new THREE.MeshLambertMaterial({ color: PALETTE.woodDark }))
  const shapes: Record<PlantKind, Shape> = {
    pino: { geometry: pine(), material: leaves, trunk: new THREE.CylinderGeometry(0.012, 0.018, 0.1, 5).translate(0, 0.045, 0) },
    copa: { geometry: crown(), material: leaves, trunk: new THREE.CylinderGeometry(0.014, 0.022, 0.18, 5).translate(0, 0.085, 0) },
    mata: {
      geometry: merge([new THREE.IcosahedronGeometry(0.035, 0).translate(0, 0.02, 0), new THREE.IcosahedronGeometry(0.026, 0).translate(0.035, 0.014, 0.012)]),
      material: leaves,
    },
    roca: { geometry: new THREE.DodecahedronGeometry(0.055, 0).scale(1.2, 0.8, 1), material: stone },
  }
  const dummy = new THREE.Object3D()
  const color = new THREE.Color()
  const light = new THREE.Color()
  // Por tandas de terreno: de cerca solo se dibuja lo que entra en el cuadro.
  const chunks = new Map<string, PlantSpec[]>()
  for (const plant of plants) {
    const key = `${plant.kind}|${Math.floor(plant.position.x / CHUNK)}|${Math.floor(plant.position.z / CHUNK)}`
    const chunk = chunks.get(key)
    if (chunk) chunk.push(plant)
    else chunks.set(key, [plant])
  }
  for (const own of chunks.values()) {
    const kind = own[0].kind
    const { geometry, material, trunk } = shapes[kind]
    const crowns = new THREE.InstancedMesh(geometry, material, own.length)
    const trunks = trunk && new THREE.InstancedMesh(trunk, bark, own.length)
    own.forEach((plant, i) => {
      dummy.position.set(plant.position.x, groundAt(plant.position) - 0.006, plant.position.z)
      dummy.rotation.set(0, plant.turn, 0)
      dummy.scale.set(plant.scale, plant.scale * (0.9 + plant.tone * 0.25), plant.scale)
      dummy.updateMatrix()
      crowns.setMatrixAt(i, dummy.matrix)
      trunks?.setMatrixAt(i, dummy.matrix)
      crowns.setColorAt(i, color.setHex(SHADES[kind][0]).lerp(light.setHex(SHADES[kind][1]), plant.tone).multiplyScalar(1.12))
    })
    group.add(crowns)
    if (trunks) group.add(trunks)
  }
  return group
}
