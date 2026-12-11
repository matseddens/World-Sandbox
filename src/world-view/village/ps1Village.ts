import * as THREE from 'three'
import type { Point } from '../../contracts/geometry.ts'
import { PALETTE } from '../art/palette.ts'
import type { HouseSpec, TreeSpec, VillageLayout } from '../layout/village.ts'
import { repeatsPerUnit } from '../art/catalog.ts'
import { withArt } from '../art/loader.ts'
import { applyVertexSnap, paintLeaves, paintPlanks, paintRoof, paintStone, pixelTexture } from '../ps1.ts'
import { scaleBoxUvs } from '../terrain.ts'

const WALL_REPEATS = repeatsPerUnit(32)
const TREE_SCALE = 2.2
const VARIANTS = 3

/** Aldea en estilo PS1: casas con texturas pixeladas y árboles low-poly. */
/** groundAt: altura del suelo (y de mundo) en un punto. */
export function buildPs1Village(layout: VillageLayout, trees: readonly TreeSpec[], groundAt: (point: Point) => number): THREE.Group {
  const group = new THREE.Group()
  const walls = Array.from({ length: VARIANTS }, (_, v) =>
    applyVertexSnap(new THREE.MeshLambertMaterial({ map: withArt(pixelTexture(32, 300 + v, paintPlanks(v)), `madera-${v + 1}`) })),
  )
  const roofs = Array.from({ length: VARIANTS }, (_, v) =>
    applyVertexSnap(new THREE.MeshLambertMaterial({ map: withArt(pixelTexture(32, 400 + v, paintRoof(v)), `techo-${v + 1}`), flatShading: true })),
  )
  const door = applyVertexSnap(new THREE.MeshLambertMaterial({ color: PALETTE.ink }))

  for (const house of layout.houses) {
    group.add(buildHouse(house, groundAt(house.position), walls[house.variant % VARIANTS], roofs[house.variant % VARIANTS], door))
  }
  group.add(buildTrees(trees, groundAt))
  group.add(buildWell(layout.plaza.center, groundAt(layout.plaza.center), roofs[0]))
  return group
}

/** Pozo de piedra con techito: el punto de reunión en el medio de la plaza. */
function buildWell(center: Point, ground: number, roof: THREE.Material): THREE.Group {
  const group = new THREE.Group()
  group.position.set(center.x, ground, center.z)
  const stone = withArt(pixelTexture(32, 210, paintStone), 'piedra-muro')
  const ringGeometry = new THREE.CylinderGeometry(0.06, 0.065, 0.055, 8, 1, true)
  const ringUv = ringGeometry.attributes.uv
  // Una vuelta de 2πr en u y el alto en v, a la misma densidad que todo lo demás.
  for (let i = 0; i < ringUv.count; i++) {
    ringUv.setXY(i, ringUv.getX(i) * 2 * Math.PI * 0.06 * WALL_REPEATS, ringUv.getY(i) * 0.055 * WALL_REPEATS)
  }
  const ring = new THREE.Mesh(ringGeometry, applyVertexSnap(new THREE.MeshLambertMaterial({ map: stone, side: THREE.DoubleSide })))
  ring.position.y = 0.0275
  const water = new THREE.Mesh(
    new THREE.CircleGeometry(0.055, 8).rotateX(-Math.PI / 2),
    applyVertexSnap(new THREE.MeshLambertMaterial({ color: PALETTE.water })),
  )
  water.position.y = 0.035
  group.add(ring, water)

  const wood = applyVertexSnap(new THREE.MeshLambertMaterial({ color: PALETTE.earth }))
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.15, 0.012), wood)
    post.position.set(side * 0.058, 0.075, 0)
    group.add(post)
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.01, 0.01), wood)
  beam.position.y = 0.13
  const cover = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.06, 4).rotateY(Math.PI / 4), roof)
  cover.position.y = 0.18
  group.add(beam, cover)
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

const LEAF_TONES = [PALETTE.leafDark, PALETTE.leaf, PALETTE.grass]

/**
 * Árboles instanciados por especie: pinos de cono y árboles de copa redonda.
 * Cada uno lleva su tamaño y su tono de verde de la paleta.
 */
function buildTrees(trees: readonly TreeSpec[], groundAt: (point: Point) => number): THREE.Group {
  const group = new THREE.Group()
  const trunkMaterial = applyVertexSnap(new THREE.MeshLambertMaterial({ color: PALETTE.earthDark }))
  const leafMaterial = applyVertexSnap(
    new THREE.MeshLambertMaterial({ map: withArt(pixelTexture(16, 500, paintLeaves), 'hojas'), flatShading: true }),
  )
  const species = {
    pino: {
      trunk: new THREE.CylinderGeometry(0.012 * TREE_SCALE, 0.018 * TREE_SCALE, 0.06 * TREE_SCALE, 5),
      trunkHeight: 0.06,
      canopy: new THREE.ConeGeometry(0.07 * TREE_SCALE, 0.2 * TREE_SCALE, 6),
      canopyCenter: 0.06 + 0.1,
    },
    copa: {
      trunk: new THREE.CylinderGeometry(0.014 * TREE_SCALE, 0.02 * TREE_SCALE, 0.08 * TREE_SCALE, 5),
      trunkHeight: 0.08,
      canopy: new THREE.IcosahedronGeometry(0.075 * TREE_SCALE, 0),
      canopyCenter: 0.08 + 0.06,
    },
  }
  const dummy = new THREE.Object3D()
  const color = new THREE.Color()
  for (const [kind, shape] of Object.entries(species) as [TreeSpec['kind'], (typeof species)['pino']][]) {
    const ofKind = trees.filter((tree) => tree.kind === kind)
    if (ofKind.length === 0) continue
    const trunks = new THREE.InstancedMesh(shape.trunk, trunkMaterial, ofKind.length)
    const canopies = new THREE.InstancedMesh(shape.canopy, leafMaterial, ofKind.length)
    ofKind.forEach((tree, i) => {
      const ground = groundAt(tree.position)
      const turn = (tree.position.x * 13.7 + tree.position.z * 7.3) % (Math.PI * 2)
      dummy.rotation.set(0, turn, 0)
      dummy.scale.setScalar(tree.scale)
      dummy.position.set(tree.position.x, ground + (shape.trunkHeight / 2) * TREE_SCALE * tree.scale, tree.position.z)
      dummy.updateMatrix()
      trunks.setMatrixAt(i, dummy.matrix)
      dummy.position.set(tree.position.x, ground + shape.canopyCenter * TREE_SCALE * tree.scale, tree.position.z)
      dummy.updateMatrix()
      canopies.setMatrixAt(i, dummy.matrix)
      canopies.setColorAt(i, color.setHex(LEAF_TONES[tree.tone % LEAF_TONES.length]))
    })
    group.add(trunks, canopies)
  }
  return group
}
