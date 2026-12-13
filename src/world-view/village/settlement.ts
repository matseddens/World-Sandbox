import * as THREE from 'three'
import type { Point } from '../../contracts/geometry.ts'
import { createRandom, deriveSeed, type Random } from '../../contracts/random.ts'
import type { VillageSite } from '../../contracts/village.ts'
import { withArt } from '../art/loader.ts'
import { PALETTE } from '../art/palette.ts'
import { fieldCorners, type HouseSpec, type VillageLayout } from '../layout/village.ts'
import { applyVertexSnap, paintPlanks, paintThatch, pixelTexture } from '../ps1.ts'
import { box, place, pose, scaleUvs, StaticBatch } from './batch.ts'

/** Materiales compartidos por las construcciones. El color de cada pieza va en sus vértices. */
export function createBuildingMaterials() {
  const textured = (seed: number, name: string, paint: Parameters<typeof pixelTexture>[2]) =>
    applyVertexSnap(new THREE.MeshLambertMaterial({ map: withArt(pixelTexture(32, seed, paint), name), vertexColors: true, side: THREE.DoubleSide }))
  return {
    walls: [0, 1, 2].map((v) => textured(300 + v, `madera-${v + 1}`, paintPlanks(v))),
    roofs: [0, 1, 2].map((v) => textured(400 + v, `techo-${v + 1}`, paintThatch)),
    planks: textured(303, 'madera-2', paintPlanks(1)),
    plain: applyVertexSnap(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })),
    smoke: new THREE.MeshLambertMaterial({ color: PALETTE.snow, transparent: true, opacity: 0.5, depthWrite: false }),
    fire: new THREE.MeshBasicMaterial({ color: 0xffb04a }),
  }
}

export type BuildingMaterials = ReturnType<typeof createBuildingMaterials>

interface Kit {
  batch: StaticBatch
  materials: BuildingMaterials
  groundAt: (point: Point) => number
  random: Random
}

/** Paja nueva, vieja y con musgo. */
const ROOF_TINTS = [0xffffff, 0xffe6bc, 0xc4d0a8, 0xcdbcb4]

/** Todo lo construido de una aldea: casas, plaza, campos cercados, barco y rastros de uso. */
export function buildSettlement(site: VillageSite, layout: VillageLayout, materials: BuildingMaterials, groundAt: (point: Point) => number): THREE.Group {
  const batch = new StaticBatch()
  const kit: Kit = { batch, materials, groundAt, random: createRandom(deriveSeed(site.seed, 'construido')) }
  const tribe = new THREE.Color(site.color).getHex()
  const group = new THREE.Group()

  layout.houses.forEach((house, index) => {
    const ground = groundAt(house.position)
    const frame = place(house.position.x, ground - 0.005, house.position.z, house.rotation)
    if (site.style === 'larga') addLongHouse(kit, house, frame, tribe)
    else addRoundHouse(kit, house, frame, tribe)
    addYard(kit, house, frame)
    if (index % 3 === 0) group.add(buildSmoke(materials, house.position, ground + house.wallHeight + house.roofHeight, kit.random))
  })
  for (const field of layout.fields) addFence(kit, fieldCorners(field, 0.035))
  addPlaza(kit, layout, tribe)
  addShip(kit, site, tribe)
  group.add(batch.build())
  return group
}

/** Casa larga: techo a dos aguas casi hasta el suelo, con los tirantes cruzados en punta. */
function addLongHouse({ batch, materials, random }: Kit, house: HouseSpec, frame: THREE.Matrix4, tribe: number) {
  const { width, depth, wallHeight, roofHeight, variant } = house
  const wall = materials.walls[variant]
  const at = (m: THREE.Matrix4) => frame.clone().multiply(m)
  batch.add(box(width, wallHeight, depth), wall, at(place(0, wallHeight / 2, 0)))
  // Frentes triangulares.
  const gable = new THREE.BufferGeometry()
  gable.setAttribute('position', new THREE.Float32BufferAttribute([-width / 2, 0, 0, width / 2, 0, 0, 0, roofHeight, 0], 3))
  gable.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3))
  gable.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2))
  scaleUvs(gable, width, roofHeight)
  batch.add(gable, wall, at(place(0, wallHeight, depth / 2)))
  batch.add(gable, wall, at(place(0, wallHeight, -depth / 2, Math.PI)))

  const slope = Math.atan2(roofHeight, width / 2)
  const length = Math.hypot(roofHeight, width / 2) + 0.055
  const ridge = wallHeight + roofHeight
  const tint = ROOF_TINTS[Math.floor(random() * ROOF_TINTS.length)]
  for (const side of [-1, 1]) {
    const mid = length / 2
    batch.add(
      box(length, 0.024, depth + 0.1),
      materials.roofs[variant],
      at(pose(side * Math.cos(slope) * mid, ridge + 0.012 - Math.sin(slope) * mid, 0, 0, 0, -side * slope)),
      tint,
    )
    // Tirantes cruzados: la silueta del pueblo.
    for (const end of [-1, 1]) {
      batch.add(
        box(0.014, 0.15, 0.014),
        materials.plain,
        at(pose(-side * 0.022, ridge + 0.03, end * (depth / 2 + 0.045), 0, 0, side * (Math.PI / 2 - slope))),
        PALETTE.woodDark,
      )
    }
  }
  batch.add(box(0.03, 0.02, depth + 0.11), materials.plain, at(place(0, ridge + 0.02, 0)), PALETTE.thatchDark)
  batch.add(box(0.082, 0.13, 0.012), materials.plain, at(place(0, 0.065, depth / 2 + 0.005)), PALETTE.ink)
  batch.add(box(0.11, 0.014, 0.03), materials.plain, at(place(0, 0.137, depth / 2 + 0.01)), PALETTE.woodDark)
  // Paño del pueblo sobre la puerta.
  batch.add(box(0.05, 0.065, 0.008), materials.plain, at(place(0, wallHeight + roofHeight * 0.52, depth / 2 + 0.012)), tribe)
}

/** Choza redonda: pared baja de barro, guarda pintada y un cono de paja muy ancho. */
function addRoundHouse({ batch, materials, random }: Kit, house: HouseSpec, frame: THREE.Matrix4, tribe: number) {
  const radius = house.width / 2
  const { wallHeight, roofHeight, variant } = house
  const at = (m: THREE.Matrix4) => frame.clone().multiply(m)
  batch.add(new THREE.CylinderGeometry(radius, radius * 1.06, wallHeight, 10), materials.plain, at(place(0, wallHeight / 2, 0)), PALETTE.plaster)
  batch.add(new THREE.CylinderGeometry(radius * 1.035, radius * 1.035, 0.022, 10), materials.plain, at(place(0, wallHeight * 0.62, 0)), tribe)
  const tint = ROOF_TINTS[Math.floor(random() * ROOF_TINTS.length)]
  // Dos faldas de paja, la de abajo mucho más ancha que la pared.
  const skirt = new THREE.CylinderGeometry(radius * 0.72, radius * 1.5, roofHeight * 0.52, 12, 1, true)
  batch.add(scaleUvs(skirt, radius * 8, roofHeight * 0.7), materials.roofs[variant], at(place(0, wallHeight + roofHeight * 0.2, 0)), tint)
  const cone = new THREE.ConeGeometry(radius * 0.86, roofHeight * 0.72, 12, 1, true)
  batch.add(scaleUvs(cone, radius * 5, roofHeight * 0.8), materials.roofs[variant], at(place(0, wallHeight + roofHeight * 0.74, 0)), tint)
  batch.add(new THREE.SphereGeometry(0.022, 6, 4), materials.plain, at(place(0, wallHeight + roofHeight * 1.1, 0)), tribe)
  batch.add(box(0.085, 0.12, 0.02), materials.plain, at(place(0, 0.06, radius * 1.03)), PALETTE.ink)
  for (const side of [-1, 1]) batch.add(box(0.014, 0.15, 0.014), materials.plain, at(place(side * 0.07, 0.075, radius * 1.36)), PALETTE.woodDark)
}

/** Lo que queda alrededor de una casa donde vive gente: leña, un tendal o vasijas. */
function addYard({ batch, materials, random }: Kit, house: HouseSpec, frame: THREE.Matrix4) {
  const at = (m: THREE.Matrix4) => frame.clone().multiply(m)
  const side = random() < 0.5 ? -1 : 1
  const x = side * (house.width / 2 + 0.085)
  const kind = random()
  if (kind < 0.45) {
    for (let layer = 0; layer < 3; layer++) {
      for (let i = 0; i < 4 - layer; i++) {
        const log = new THREE.CylinderGeometry(0.013, 0.013, 0.11, 5).rotateZ(Math.PI / 2)
        batch.add(log, materials.plain, at(place(x, 0.013 + layer * 0.022, (i - (3 - layer) / 2) * 0.027)), i % 2 ? PALETTE.wood : PALETTE.woodDark)
      }
    }
  } else if (kind < 0.75) {
    const line = x + side * 0.03
    for (const end of [-1, 1]) batch.add(box(0.01, 0.14, 0.01), materials.plain, at(place(line, 0.07, end * 0.1)), PALETTE.woodDark)
    batch.add(box(0.008, 0.008, 0.22), materials.plain, at(place(line, 0.135, 0)), PALETTE.woodDark)
    const cloths = [PALETTE.dirtLight, PALETTE.roofOrange, PALETTE.plaster, PALETTE.dirtDark]
    for (let i = 0; i < 4; i++) {
      batch.add(box(0.006, 0.05 + random() * 0.03, 0.035), materials.plain, at(place(line, 0.1, -0.075 + i * 0.05)), cloths[Math.floor(random() * 4)])
    }
  } else {
    const count = 2 + Math.floor(random() * 3)
    for (let i = 0; i < count; i++) {
      const pot = new THREE.CylinderGeometry(0.02, 0.026, 0.05, 7)
      batch.add(pot, materials.plain, at(place(x + random() * 0.05 * side, 0.025, (i - 1) * 0.065)), i % 2 ? PALETTE.roofRed : PALETTE.wood)
    }
  }
}

function addFence({ batch, materials, groundAt, random }: Kit, corners: readonly Point[]) {
  corners.forEach((from, i) => {
    const to = corners[(i + 1) % corners.length]
    const length = Math.hypot(to.x - from.x, to.z - from.z)
    const posts = Math.max(2, Math.round(length / 0.11))
    const turn = Math.atan2(to.x - from.x, to.z - from.z)
    const postAt = (k: number) => ({ x: from.x + ((to.x - from.x) * k) / posts, z: from.z + ((to.z - from.z) * k) / posts })
    for (let k = 0; k < posts; k++) {
      const p = postAt(k)
      const y = groundAt(p)
      batch.add(box(0.01, 0.065, 0.01), materials.plain, pose(p.x, y + 0.03, p.z, (random() - 0.5) * 0.2, turn, (random() - 0.5) * 0.2), PALETTE.woodDark)
      // Falta algún travesaño, y un lado queda abierto para entrar.
      if (random() < 0.12 || (i === 0 && k === 1)) continue
      const next = postAt(k + 1)
      const rise = groundAt(next) - y
      const span = length / posts
      batch.add(
        box(0.006, 0.009, Math.hypot(span, rise)),
        materials.plain,
        pose((p.x + next.x) / 2, y + rise / 2 + 0.045, (p.z + next.z) / 2, -Math.atan2(rise, span), turn, 0),
        PALETTE.wood,
      )
    }
  })
}

/** La plaza: fogón con troncos alrededor y un poste con los colores del pueblo. */
function addPlaza({ batch, materials, groundAt }: Kit, layout: VillageLayout, tribe: number) {
  const { center } = layout.plaza
  const y = groundAt(center)
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2
    batch.add(new THREE.DodecahedronGeometry(0.018, 0), materials.plain, place(center.x + Math.cos(a) * 0.06, y + 0.008, center.z + Math.sin(a) * 0.06, a), PALETTE.stoneDark)
  }
  for (const a of [0.3, 1.4, 2.5]) batch.add(box(0.016, 0.016, 0.1), materials.plain, place(center.x, y + 0.012 + a * 0.005, center.z, a), PALETTE.ink)
  batch.add(new THREE.ConeGeometry(0.028, 0.085, 5), materials.fire, place(center.x, y + 0.05, center.z))
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.5
    const log = new THREE.CylinderGeometry(0.017, 0.017, 0.13, 6).rotateZ(Math.PI / 2)
    batch.add(log, materials.plain, place(center.x + Math.sin(a) * 0.17, y + 0.016, center.z + Math.cos(a) * 0.17, a), PALETTE.wood)
  }
  const pole = { x: center.x + 0.22, z: center.z - 0.16 }
  const base = groundAt(pole)
  batch.add(box(0.028, 0.5, 0.028), materials.plain, place(pole.x, base + 0.25, pole.z, 0.4), PALETTE.woodDark)
  const rings: [number, number][] = [
    [0.2, tribe],
    [0.3, PALETTE.plaster],
    [0.4, tribe],
  ]
  for (const [height, color] of rings) batch.add(box(0.04, 0.04, 0.04), materials.plain, place(pole.x, base + height, pole.z, 0.4), color)
  batch.add(box(0.15, 0.1, 0.006), materials.plain, place(pole.x + 0.085, base + 0.46, pole.z, 0.12), tribe)
}

/** El barco en el que llegaron, varado y a medio desarmar, con bultos alrededor. */
function addShip({ batch, materials, groundAt, random }: Kit, site: VillageSite, tribe: number) {
  const { landing } = site
  const turn = Math.atan2(site.center.x - landing.x, site.center.z - landing.z) + 0.5
  const frame = pose(landing.x, groundAt(landing) + 0.02, landing.z, 0, turn, 0.16)
  const at = (m: THREE.Matrix4) => frame.clone().multiply(m)
  const LENGTH = 1.5
  const RIBS = 12
  const half = (t: number) => 0.21 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), 2.6)), 0.8)
  const keel = (t: number) => 0.2 * Math.pow(Math.abs(t), 3)
  for (let i = 0; i < RIBS; i++) {
    const start = (i / RIBS) * 2 - 1
    const end = ((i + 1) / RIBS) * 2 - 1
    const t = (start + end) / 2
    const z = (t * LENGTH) / 2
    for (const side of [-1, 1]) {
      // A popa ya se llevaron las tablas para las primeras casas: quedan las cuadernas.
      const planks = i < 4 && side === 1 ? 1 : 4
      for (let k = 0; k < planks; k++) {
        const u = (k + 0.5) / 4
        const open = Math.sin((u * Math.PI) / 2)
        const yaw = Math.atan2(side * (half(end) - half(start)) * open, LENGTH / RIBS)
        batch.add(
          box(0.016, 0.085, LENGTH / RIBS + 0.02),
          materials.planks,
          at(pose(side * half(t) * open, keel(t) + 0.24 * (1 - Math.cos((u * Math.PI) / 2)) + 0.02, z, 0, yaw, -side * (1 - u) * 1.15)),
          k === 3 ? tribe : 0xc8b8a8,
        )
      }
      batch.add(box(0.014, 0.2, 0.016), materials.plain, at(pose(side * half(t) * 0.93, keel(t) + 0.17, z, 0, 0, -side * 0.22)), PALETTE.woodDark)
    }
  }
  batch.add(box(0.03, 0.03, LENGTH * 0.86), materials.plain, at(place(0, 0.02, 0)), PALETTE.woodDark)
  batch.add(box(0.03, 0.72, 0.03), materials.plain, at(pose(0, 0.38, 0.1, 0.08, 0, 0)), PALETTE.woodDark)
  batch.add(box(0.5, 0.02, 0.02), materials.plain, at(pose(0.03, 0.6, 0.12, 0, 0.1, 0.3)), PALETTE.woodDark)
  // Jirón de la vela.
  batch.add(box(0.19, 0.2, 0.006), materials.plain, at(pose(0.12, 0.52, 0.13, 0.12, 0.1, 0.3)), PALETTE.plaster)
  for (let i = 0; i < 6; i++) {
    const a = i * 1.1 + turn
    const p = { x: landing.x + Math.cos(a) * (0.42 + random() * 0.15), z: landing.z + Math.sin(a) * (0.42 + random() * 0.15) }
    const size = 0.045 + random() * 0.03
    batch.add(box(size, size, size), materials.planks, place(p.x, groundAt(p) + size / 2, p.z, random() * 3), 0xd8c8b8)
  }
}

/** Humo quieto: unas pocas bolas que suben y se abren con el viento del oeste. */
function buildSmoke(materials: BuildingMaterials, from: Point, top: number, random: Random): THREE.Group {
  const group = new THREE.Group()
  for (let i = 0; i < 7; i++) {
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.018 + i * 0.0075, 0), materials.smoke)
    puff.position.set(from.x + i * i * 0.006 + random() * 0.012, top + 0.02 + i * 0.048, from.z - i * 0.008)
    puff.rotation.set(random() * 3, random() * 3, 0)
    puff.userData.noShadow = true
    group.add(puff)
  }
  return group
}
