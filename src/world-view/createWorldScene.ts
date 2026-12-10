import * as THREE from 'three'
import type { Point } from '../contracts/geometry.ts'
import type { MapLandmark, MapWall, WorldMap } from '../contracts/map.ts'

export interface WorldScene {
  dispose(): void
}

const LAND_HEIGHT = 0.4
const WALL_HEIGHT = 0.9
const WALL_WIDTH = 0.25
const REGION_COLORS = [0xc9b27c, 0xb8a46e, 0xa89a66, 0xbfae78, 0xae9f6a, 0xc4b07a]

/**
 * Vista estratégica provisoria: dibuja el mapa desde sus datos.
 * Las regiones se extruden sobre el mar, el muro sigue su trazado y los
 * desembarcos se marcan en su posición. La cámara y la aldea llegan en WS-03.
 */
export function createWorldScene(container: HTMLElement, map: WorldMap): WorldScene {
  const renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  container.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x0d1b24)

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200)
  camera.position.set(0, 20, 15)
  camera.lookAt(0, 0, 0.5)

  scene.add(new THREE.HemisphereLight(0xdfe8f0, 0x2a3a44, 1.2))
  const sun = new THREE.DirectionalLight(0xfff1d6, 1.6)
  sun.position.set(6, 12, 4)
  scene.add(sun)

  const sea = new THREE.Mesh(new THREE.CircleGeometry(60, 48), new THREE.MeshLambertMaterial({ color: 0x1f4a5c }))
  sea.rotation.x = -Math.PI / 2
  scene.add(sea)

  map.regions.forEach((region, index) => {
    scene.add(createRegionMesh(region.polygon, REGION_COLORS[index % REGION_COLORS.length]))
    scene.add(createRegionBorder(region.polygon))
  })
  map.walls.forEach((wall) => scene.add(createWall(wall)))
  map.landmarks.forEach((landmark) => scene.add(createLandingMarker(landmark)))

  const resize = () => {
    const { clientWidth, clientHeight } = container
    if (clientWidth === 0 || clientHeight === 0) return
    renderer.setSize(clientWidth, clientHeight)
    camera.aspect = clientWidth / clientHeight
    camera.updateProjectionMatrix()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(container)
  resize()

  renderer.setAnimationLoop(() => renderer.render(scene, camera))

  return {
    dispose() {
      renderer.setAnimationLoop(null)
      observer.disconnect()
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
          object.geometry.dispose()
          const materials = Array.isArray(object.material) ? object.material : [object.material]
          materials.forEach((material) => material.dispose())
        }
      })
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}

/** Extrude el polígono de una región. La forma se arma en (x, -z) y se gira al plano del suelo. */
function createRegionMesh(polygon: readonly Point[], color: number): THREE.Mesh {
  const shape = new THREE.Shape(polygon.map((p) => new THREE.Vector2(p.x, -p.z)))
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: LAND_HEIGHT, bevelEnabled: false })
  geometry.rotateX(-Math.PI / 2)
  return new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color, flatShading: true }))
}

function createRegionBorder(polygon: readonly Point[]): THREE.LineLoop {
  const points = polygon.map((p) => new THREE.Vector3(p.x, LAND_HEIGHT + 0.01, p.z))
  return new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineBasicMaterial({ color: 0x5a4a30, transparent: true, opacity: 0.5 }),
  )
}

/** Un tramo de muro por cada segmento del trazado. */
function createWall(wall: MapWall): THREE.Group {
  const group = new THREE.Group()
  for (let i = 1; i < wall.path.length; i++) {
    const from = wall.path[i - 1]
    const to = wall.path[i]
    const dx = to.x - from.x
    const dz = to.z - from.z
    const segment = new THREE.Mesh(
      new THREE.BoxGeometry(WALL_WIDTH, WALL_HEIGHT, Math.hypot(dx, dz)),
      new THREE.MeshLambertMaterial({ color: 0x6b6157, flatShading: true }),
    )
    segment.position.set((from.x + to.x) / 2, LAND_HEIGHT + WALL_HEIGHT / 2, (from.z + to.z) / 2)
    segment.rotation.y = Math.atan2(dx, dz)
    group.add(segment)
  }
  return group
}

function createLandingMarker(landmark: MapLandmark): THREE.Mesh {
  const marker = new THREE.Mesh(
    new THREE.ConeGeometry(0.3, 0.8, 6),
    new THREE.MeshLambertMaterial({ color: 0xd9643a, flatShading: true }),
  )
  marker.position.set(landmark.position.x, LAND_HEIGHT + 0.4, landmark.position.z)
  return marker
}
