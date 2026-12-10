import * as THREE from 'three'
import type { Point } from '../contracts/geometry.ts'
import type { MapLandmark, MapWall, WorldMap } from '../contracts/map.ts'
import { applyVertexSnap, paintGround, paintStone, pixelTexture } from './ps1.ts'
import type { ViewStyle } from './style.ts'

export const LAND_HEIGHT = 0.4
const WALL_HEIGHT = 0.9
const WALL_WIDTH = 0.25
const REGION_TINTS = [0xc9b27c, 0xb8a46e, 0xa89a66, 0xbfae78, 0xae9f6a, 0xc4b07a]
const GROUND_TEXELS_PER_UNIT = 2

/** Mar, regiones, bordes, muro y desembarcos dibujados desde el mapa. */
export function buildTerrain(map: WorldMap, style: ViewStyle): THREE.Group {
  const group = new THREE.Group()
  const ps1 = style === 'ps1'

  const sea = new THREE.Mesh(new THREE.CircleGeometry(60, 48), new THREE.MeshLambertMaterial({ color: 0x1f4a5c }))
  sea.rotation.x = -Math.PI / 2
  group.add(sea)

  const ground = ps1 ? pixelTexture(32, 101, paintGround) : null
  if (ground) ground.repeat.set(GROUND_TEXELS_PER_UNIT / 1, GROUND_TEXELS_PER_UNIT / 1)

  map.regions.forEach((region, index) => {
    const material = ps1
      ? applyVertexSnap(new THREE.MeshLambertMaterial({ map: ground, color: 0xffffff }))
      : new THREE.MeshLambertMaterial({ color: REGION_TINTS[index % REGION_TINTS.length], flatShading: true })
    group.add(regionMesh(region.polygon, material))
    group.add(regionBorder(region.polygon))
  })

  map.walls.forEach((wall) => group.add(wallMeshes(wall, ps1)))
  map.landmarks.forEach((landmark) => group.add(landingMarker(landmark, ps1)))
  return group
}

/** Centro del rectángulo que contiene todas las regiones. */
export function mapCenter(map: WorldMap): Point {
  const points = map.regions.flatMap((region) => region.polygon)
  const xs = points.map((p) => p.x)
  const zs = points.map((p) => p.z)
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...zs) + Math.max(...zs)) / 2 }
}

/** Extrude el polígono de una región. La forma se arma en (x, -z) y se gira al plano del suelo. */
function regionMesh(polygon: readonly Point[], material: THREE.Material): THREE.Mesh {
  const shape = new THREE.Shape(polygon.map((p) => new THREE.Vector2(p.x, -p.z)))
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: LAND_HEIGHT, bevelEnabled: false })
  geometry.rotateX(-Math.PI / 2)
  return new THREE.Mesh(geometry, material)
}

function regionBorder(polygon: readonly Point[]): THREE.LineLoop {
  const points = polygon.map((p) => new THREE.Vector3(p.x, LAND_HEIGHT + 0.005, p.z))
  return new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineBasicMaterial({ color: 0x5a4a30, transparent: true, opacity: 0.45 }),
  )
}

/** Un tramo de muro por cada segmento del trazado. */
function wallMeshes(wall: MapWall, ps1: boolean): THREE.Group {
  const group = new THREE.Group()
  for (let i = 1; i < wall.path.length; i++) {
    const from = wall.path[i - 1]
    const to = wall.path[i]
    const dx = to.x - from.x
    const dz = to.z - from.z
    const length = Math.hypot(dx, dz)
    let material: THREE.Material
    if (ps1) {
      const stone = pixelTexture(32, 202 + i, paintStone)
      stone.repeat.set(1, 1)
      material = applyVertexSnap(new THREE.MeshLambertMaterial({ map: stone }))
      // La caja usa las mismas UV en cada cara; repetir según el largo mantiene la piedra en escala.
      const geometry = new THREE.BoxGeometry(WALL_WIDTH, WALL_HEIGHT, length)
      scaleBoxUvs(geometry, WALL_WIDTH, WALL_HEIGHT, length, 2.2)
      group.add(placeSegment(new THREE.Mesh(geometry, material), from, dx, dz))
    } else {
      material = new THREE.MeshLambertMaterial({ color: 0x6b6157, flatShading: true })
      group.add(placeSegment(new THREE.Mesh(new THREE.BoxGeometry(WALL_WIDTH, WALL_HEIGHT, length), material), from, dx, dz))
    }
  }
  return group
}

function placeSegment(mesh: THREE.Mesh, from: Point, dx: number, dz: number): THREE.Mesh {
  mesh.position.set(from.x + dx / 2, LAND_HEIGHT + WALL_HEIGHT / 2, from.z + dz / 2)
  mesh.rotation.y = Math.atan2(dx, dz)
  return mesh
}

/** Escala las UV de cada cara de una caja según su tamaño real, para que la textura no se estire. */
export function scaleBoxUvs(geometry: THREE.BoxGeometry, width: number, height: number, depth: number, texelsPerUnit: number) {
  const uv = geometry.attributes.uv
  // Orden de caras de BoxGeometry: +x, -x, +y, -y, +z, -z; 4 vértices por cara.
  const faceSizes: [number, number][] = [
    [depth, height],
    [depth, height],
    [width, depth],
    [width, depth],
    [width, height],
    [width, height],
  ]
  faceSizes.forEach(([u, v], face) => {
    for (let k = 0; k < 4; k++) {
      const index = face * 4 + k
      uv.setXY(index, uv.getX(index) * u * texelsPerUnit, uv.getY(index) * v * texelsPerUnit)
    }
  })
  uv.needsUpdate = true
}

function landingMarker(landmark: MapLandmark, ps1: boolean): THREE.Mesh {
  const material = new THREE.MeshLambertMaterial({ color: 0xd9643a, flatShading: true })
  const marker = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.35, 6), ps1 ? applyVertexSnap(material) : material)
  marker.position.set(landmark.position.x, LAND_HEIGHT + 0.175, landmark.position.z)
  return marker
}
