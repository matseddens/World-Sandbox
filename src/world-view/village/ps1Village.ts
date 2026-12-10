import * as THREE from 'three'
import type { Point } from '../../contracts/geometry.ts'
import type { HouseSpec, VillageLayout } from '../layout/village.ts'
import { withArt } from '../art/loader.ts'
import { applyVertexSnap, paintLeaves, paintPlanks, paintRoof, pixelTexture } from '../ps1.ts'
import { LAND_HEIGHT, scaleBoxUvs } from '../terrain.ts'

const WALL_TEXELS_PER_UNIT = 4
const VARIANTS = 3

/** Aldea en estilo PS1: casas con texturas pixeladas y árboles low-poly. */
export function buildPs1Village(layout: VillageLayout): THREE.Group {
  const group = new THREE.Group()
  const walls = Array.from({ length: VARIANTS }, (_, v) =>
    applyVertexSnap(new THREE.MeshLambertMaterial({ map: withArt(pixelTexture(32, 300 + v, paintPlanks(v)), `madera-${v + 1}`) })),
  )
  const roofs = Array.from({ length: VARIANTS }, (_, v) =>
    applyVertexSnap(new THREE.MeshLambertMaterial({ map: withArt(pixelTexture(32, 400 + v, paintRoof(v)), `techo-${v + 1}`), flatShading: true })),
  )
  const door = applyVertexSnap(new THREE.MeshLambertMaterial({ color: 0x2e2218 }))

  for (const house of layout.houses) {
    group.add(buildHouse(house, walls[house.variant % VARIANTS], roofs[house.variant % VARIANTS], door))
  }
  group.add(buildTrees(layout.trees))
  return group
}

function buildHouse(house: HouseSpec, wall: THREE.Material, roof: THREE.Material, door: THREE.Material): THREE.Group {
  const group = new THREE.Group()
  group.position.set(house.position.x, LAND_HEIGHT, house.position.z)
  group.rotation.y = house.rotation

  const bodyGeometry = new THREE.BoxGeometry(house.width, house.wallHeight, house.depth)
  scaleBoxUvs(bodyGeometry, house.width, house.wallHeight, house.depth, WALL_TEXELS_PER_UNIT)
  const body = new THREE.Mesh(bodyGeometry, wall)
  body.position.y = house.wallHeight / 2
  group.add(body)

  // Pirámide de base cuadrada de lado 1 y altura 1, escalada a la casa con algo de alero.
  const roofGeometry = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4)
  roofGeometry.rotateY(Math.PI / 4)
  const roofMesh = new THREE.Mesh(roofGeometry, roof)
  roofMesh.scale.set(house.width * 1.2, house.roofHeight, house.depth * 1.2)
  roofMesh.position.y = house.wallHeight + house.roofHeight / 2
  group.add(roofMesh)

  const doorMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.085), door)
  doorMesh.position.set(0, 0.0425, house.depth / 2 + 0.002)
  group.add(doorMesh)
  return group
}

/** Árboles instanciados: dos llamadas de dibujo para todos. */
function buildTrees(trees: readonly Point[]): THREE.Group {
  const group = new THREE.Group()
  const trunkGeometry = new THREE.CylinderGeometry(0.012, 0.018, 0.06, 5)
  const canopyGeometry = new THREE.ConeGeometry(0.07, 0.2, 6)
  const trunks = new THREE.InstancedMesh(
    trunkGeometry,
    applyVertexSnap(new THREE.MeshLambertMaterial({ color: 0x5a4030 })),
    trees.length,
  )
  const canopies = new THREE.InstancedMesh(
    canopyGeometry,
    applyVertexSnap(new THREE.MeshLambertMaterial({ map: withArt(pixelTexture(16, 500, paintLeaves), 'hojas'), flatShading: true })),
    trees.length,
  )
  const dummy = new THREE.Object3D()
  trees.forEach((tree, i) => {
    const scale = 0.85 + ((i * 37) % 10) / 30
    dummy.scale.setScalar(scale)
    dummy.position.set(tree.x, LAND_HEIGHT + 0.03 * scale, tree.z)
    dummy.updateMatrix()
    trunks.setMatrixAt(i, dummy.matrix)
    dummy.position.set(tree.x, LAND_HEIGHT + (0.06 + 0.1) * scale, tree.z)
    dummy.updateMatrix()
    canopies.setMatrixAt(i, dummy.matrix)
  })
  group.add(trunks, canopies)
  return group
}
