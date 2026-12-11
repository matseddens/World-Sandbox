import * as THREE from 'three'
import type { Point } from '../../contracts/geometry.ts'
import type { HouseSpec, VillageLayout } from '../layout/village.ts'
import { repeatsPerUnit } from '../art/catalog.ts'
import { withArt } from '../art/loader.ts'
import { applyVertexSnap, paintLeaves, paintPlanks, paintRoof, pixelTexture } from '../ps1.ts'
import { scaleBoxUvs } from '../terrain.ts'

const WALL_REPEATS = repeatsPerUnit(32)
const TREE_SCALE = 2.2
const VARIANTS = 3

/** Aldea en estilo PS1: casas con texturas pixeladas y árboles low-poly. */
/** groundAt: altura del suelo (y de mundo) en un punto. */
export function buildPs1Village(layout: VillageLayout, groundAt: (point: Point) => number): THREE.Group {
  const group = new THREE.Group()
  const walls = Array.from({ length: VARIANTS }, (_, v) =>
    applyVertexSnap(new THREE.MeshLambertMaterial({ map: withArt(pixelTexture(32, 300 + v, paintPlanks(v)), `madera-${v + 1}`) })),
  )
  const roofs = Array.from({ length: VARIANTS }, (_, v) =>
    applyVertexSnap(new THREE.MeshLambertMaterial({ map: withArt(pixelTexture(32, 400 + v, paintRoof(v)), `techo-${v + 1}`), flatShading: true })),
  )
  const door = applyVertexSnap(new THREE.MeshLambertMaterial({ color: 0x2e2218 }))

  for (const house of layout.houses) {
    group.add(buildHouse(house, groundAt(house.position), walls[house.variant % VARIANTS], roofs[house.variant % VARIANTS], door))
  }
  group.add(buildTrees(layout.trees, groundAt))
  return group
}

function buildHouse(house: HouseSpec, ground: number, wall: THREE.Material, roof: THREE.Material, door: THREE.Material): THREE.Group {
  const group = new THREE.Group()
  group.position.set(house.position.x, ground, house.position.z)
  group.rotation.y = house.rotation

  const bodyGeometry = new THREE.BoxGeometry(house.width, house.wallHeight, house.depth)
  scaleBoxUvs(bodyGeometry, house.width, house.wallHeight, house.depth, WALL_REPEATS)
  const body = new THREE.Mesh(bodyGeometry, wall)
  body.position.y = house.wallHeight / 2
  group.add(body)

  // Pirámide de base cuadrada de lado 1 y altura 1, escalada a la casa con algo de alero.
  const roofGeometry = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4)
  roofGeometry.rotateY(Math.PI / 4)
  // Las UV del cono dan una vuelta entera en u y van de 0 a 1 en v: se escalan al tamaño real.
  const slant = Math.hypot(house.roofHeight, house.depth * 0.6)
  const perimeter = 2 * (house.width + house.depth) * 1.2
  const roofUv = roofGeometry.attributes.uv
  for (let i = 0; i < roofUv.count; i++) {
    roofUv.setXY(i, roofUv.getX(i) * perimeter * repeatsPerUnit(32), roofUv.getY(i) * slant * repeatsPerUnit(32))
  }
  const roofMesh = new THREE.Mesh(roofGeometry, roof)
  roofMesh.scale.set(house.width * 1.2, house.roofHeight, house.depth * 1.2)
  roofMesh.position.y = house.wallHeight + house.roofHeight / 2
  group.add(roofMesh)

  const doorMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.14), door)
  doorMesh.position.set(0, 0.07, house.depth / 2 + 0.002)
  group.add(doorMesh)
  return group
}

/** Árboles instanciados: dos llamadas de dibujo para todos. */
function buildTrees(trees: readonly Point[], groundAt: (point: Point) => number): THREE.Group {
  const group = new THREE.Group()
  const trunkGeometry = new THREE.CylinderGeometry(0.012 * TREE_SCALE, 0.018 * TREE_SCALE, 0.06 * TREE_SCALE, 5)
  const canopyGeometry = new THREE.ConeGeometry(0.07 * TREE_SCALE, 0.2 * TREE_SCALE, 6)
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
    const ground = groundAt(tree)
    dummy.position.set(tree.x, ground + 0.03 * TREE_SCALE * scale, tree.z)
    dummy.updateMatrix()
    trunks.setMatrixAt(i, dummy.matrix)
    dummy.position.set(tree.x, ground + (0.06 + 0.1) * TREE_SCALE * scale, tree.z)
    dummy.updateMatrix()
    canopies.setMatrixAt(i, dummy.matrix)
  })
  group.add(trunks, canopies)
  return group
}
