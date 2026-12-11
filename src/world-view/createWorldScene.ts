import * as THREE from 'three'
import type { Point } from '../contracts/geometry.ts'
import type { WorldMap } from '../contracts/map.ts'
import type { VillageSite } from '../contracts/village.ts'
import { approachView, CAMERA_FOV_DEGREES, cameraPose, clampZoom, QUARTER_TURN, type CameraView } from './camera.ts'
import { PALETTE } from './art/palette.ts'
import { coverAt, layoutGroundCover } from './layout/groundCover.ts'
import { groundOffsetAt, layoutSteps } from './layout/steps.ts'
import { layoutVillage } from './layout/village.ts'
import { PS1_LINES } from './ps1.ts'
import { buildTerrain, LAND_HEIGHT, mapCenter } from './terrain.ts'
import { buildPs1Village } from './village/ps1Village.ts'
import { buildStepGround } from './village/stepGround.ts'
import { createVillagers } from './village/villagers.ts'

export interface SceneStats {
  drawCalls: number
  triangles: number
  /** Tiempo de CPU para actualizar y dibujar un cuadro, promedio. */
  frameMs: number
  fps: number
  resolution: string
}

export interface WorldSceneOptions {
  village: VillageSite
  initialView?: CameraView
  onStats?: (stats: SceneStats) => void
}

export interface WorldScene {
  dispose(): void
  getView(): CameraView
  goToMap(): void
  goToVillage(): void
  /** Gira la vista un cuarto de vuelta: 1 en sentido horario, -1 al revés. */
  rotate(direction: 1 | -1): void
}

const VILLAGE_ZOOM = 1
const SHADOW_MAP_SIZE = 2048
/** Medio lado del área con sombras alrededor del foco. */
const SHADOW_RADIUS = 6
/** Dirección del sol: desde el sudoeste, bajo, de tarde. */
const SUN_OFFSET = { x: -6, y: 7, z: 4 }
const DOUBLE_CLICK_ZOOM = 0.85
const WHEEL_SENSITIVITY = 0.0012
const DRAG_THRESHOLD_PX = 3

/**
 * Escena del mundo a las dos escalas. Desde el mapa se puede bajar a la aldea
 * con la rueda, el doble clic o el botón, y volver. El mapa y la aldea son la
 * misma escena: el zoom conserva la ubicación.
 */
export function createWorldScene(container: HTMLElement, map: WorldMap, options: WorldSceneOptions): WorldScene {
  const { village } = options

  // Estilo PS1: pocas líneas, sin suavizado, ampliado con píxeles duros.
  const renderer = new THREE.WebGLRenderer({ antialias: false })
  // Sombras de borde duro, como pintadas: sin filtrado.
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.BasicShadowMap
  renderer.domElement.style.imageRendering = 'pixelated'
  renderer.domElement.style.display = 'block'
  renderer.domElement.style.touchAction = 'none'
  container.appendChild(renderer.domElement)

  // Cielo de bruma clara: lo lejano se funde en él, como en las referencias.
  const background = new THREE.Color(PALETTE.haze)
  const scene = new THREE.Scene()
  scene.background = background
  const fog = new THREE.Fog(background, 100, 200)
  scene.fog = fog

  const camera = new THREE.PerspectiveCamera(CAMERA_FOV_DEGREES, 1, 0.05, 200)

  // Luz de tarde: sol cálido desde el sudoeste, cielo frío de relleno. El sol
  // de costado separa las caras de las terrazas y proyecta sombras largas.
  scene.add(new THREE.HemisphereLight(0xb8cce0, 0x4a3c2c, 1.05))
  const sun = new THREE.DirectionalLight(0xffdcae, 2.1)
  sun.castShadow = true
  sun.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE)
  const shadowCamera = sun.shadow.camera
  shadowCamera.left = -SHADOW_RADIUS
  shadowCamera.right = SHADOW_RADIUS
  shadowCamera.top = SHADOW_RADIUS
  shadowCamera.bottom = -SHADOW_RADIUS
  shadowCamera.near = 0.1
  shadowCamera.far = 40
  sun.shadow.bias = -0.0008
  sun.shadow.normalBias = 0.01
  scene.add(sun, sun.target)
  // El sol acompaña al foco: así la zona con sombras es siempre la que se mira.
  const placeSun = (focus: Point, ground: number) => {
    sun.position.set(focus.x + SUN_OFFSET.x, ground + SUN_OFFSET.y, focus.z + SUN_OFFSET.z)
    sun.target.position.set(focus.x, ground, focus.z)
  }

  const terrain = buildTerrain(map)
  // El suelo del mapa queda fuera de las sombras: está casi en el mismo plano
  // que las casillas y dibujaba franjas. Las sombras viven en la parcela.
  terrain.traverse((object) => {
    if (object instanceof THREE.Mesh) object.userData.noShadow = true
  })
  scene.add(terrain)

  const region = map.regions.find((r) => r.id === village.regionId)
  if (!region) throw new Error(`La aldea "${village.id}" apunta a la región "${village.regionId}", que no existe.`)
  const layout = layoutVillage(village, region.polygon)
  const steps = layoutSteps(village, region.polygon, layout)
  const groundAt = (point: Point) => LAND_HEIGHT + groundOffsetAt(steps, point)
  const cover = layoutGroundCover(village, region.polygon, layout, steps)
  // Los árboles no crecen en caminos, plaza ni campos.
  const trees = layout.trees.filter((tree) => coverAt(steps, cover, tree.position) === 'pasto')
  scene.add(buildStepGround(steps, cover, region.polygon))
  scene.add(buildPs1Village(layout, trees, groundAt))
  const villagers = createVillagers(village.villagers, layout.walkPoints, village.seed + 50, groundAt)
  scene.add(villagers.group)
  scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || object.userData.flatShadow || object.userData.noShadow) return
    object.castShadow = true
    object.receiveShadow = true
  })

  // --- Cámara -------------------------------------------------------------
  const center = mapCenter(map)
  let view: CameraView = options.initialView ?? { focus: center, zoom: 0 }
  let target: CameraView = { focus: { ...view.focus }, zoom: view.zoom, heading: view.heading ?? 0 }

  // La cámara sigue la altura del suelo con suavizado, para no saltar en cada escalón.
  let cameraGround = groundAt(view.focus)
  const applyCamera = () => {
    const pose = cameraPose(view, cameraGround)
    camera.position.set(pose.position.x, pose.position.y, pose.position.z)
    camera.lookAt(pose.target.x, pose.target.y, pose.target.z)
    const distance = camera.position.distanceTo(new THREE.Vector3(pose.target.x, pose.target.y, pose.target.z))
    fog.near = distance * 1.2
    fog.far = distance * 4.5
  }

  const raycaster = new THREE.Raycaster()
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -LAND_HEIGHT)
  const groundPointAt = (clientX: number, clientY: number): Point | null => {
    const rect = renderer.domElement.getBoundingClientRect()
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1)
    raycaster.setFromCamera(ndc, camera)
    const hit = raycaster.ray.intersectPlane(groundPlane, new THREE.Vector3())
    return hit ? { x: hit.x, z: hit.z } : null
  }
  const clampFocus = (p: Point): Point => ({ x: Math.min(14, Math.max(-14, p.x)), z: Math.min(10, Math.max(-10, p.z)) })
  const lerpPoint = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t })

  const onWheel = (event: WheelEvent) => {
    event.preventDefault()
    const delta = -event.deltaY * WHEEL_SENSITIVITY
    target.zoom = clampZoom(target.zoom + delta)
    if (delta > 0) {
      // Al acercarse, el foco va hacia lo que está bajo el cursor.
      const under = groundPointAt(event.clientX, event.clientY)
      if (under) target.focus = clampFocus(lerpPoint(target.focus, under, Math.min(1, delta * 3)))
    } else {
      // Al alejarse, el foco vuelve hacia el centro del mapa.
      target.focus = lerpPoint(target.focus, center, Math.min(1, -delta * 2 * (1 - target.zoom)))
    }
  }

  let drag: { start: Point; x: number; y: number; moved: boolean } | null = null
  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0) return
    const start = groundPointAt(event.clientX, event.clientY)
    if (!start) return
    drag = { start, x: event.clientX, y: event.clientY, moved: false }
    renderer.domElement.setPointerCapture(event.pointerId)
  }
  const onPointerMove = (event: PointerEvent) => {
    if (!drag) return
    if (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < DRAG_THRESHOLD_PX) return
    drag.moved = true
    const current = groundPointAt(event.clientX, event.clientY)
    if (!current) return
    // El punto tomado queda bajo el cursor: el foco se corre lo que se movió el suelo.
    view = { ...view, focus: clampFocus({ x: view.focus.x + drag.start.x - current.x, z: view.focus.z + drag.start.z - current.z }) }
    target = { ...target, focus: { ...view.focus } }
    applyCamera()
  }
  const onPointerUp = (event: PointerEvent) => {
    drag = null
    if (renderer.domElement.hasPointerCapture(event.pointerId)) renderer.domElement.releasePointerCapture(event.pointerId)
  }
  const onDoubleClick = (event: MouseEvent) => {
    const point = groundPointAt(event.clientX, event.clientY)
    if (!point) return
    target = { ...target, focus: clampFocus(point), zoom: Math.max(target.zoom, DOUBLE_CLICK_ZOOM) }
  }

  const rotate = (direction: 1 | -1) => {
    // El objetivo queda siempre en un múltiplo exacto de cuarto de vuelta.
    const current = Math.round((target.heading ?? 0) / QUARTER_TURN)
    target = { ...target, heading: (current + direction) * QUARTER_TURN }
  }
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const key = event.key.toLowerCase()
    if (key === 'q') rotate(-1)
    else if (key === 'e') rotate(1)
  }
  window.addEventListener('keydown', onKeyDown)

  const canvas = renderer.domElement
  canvas.addEventListener('wheel', onWheel, { passive: false })
  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerup', onPointerUp)
  canvas.addEventListener('pointercancel', onPointerUp)
  canvas.addEventListener('dblclick', onDoubleClick)

  // --- Tamaño ---------------------------------------------------------------
  const resize = () => {
    const { clientWidth, clientHeight } = container
    if (clientWidth === 0 || clientHeight === 0) return
    renderer.setPixelRatio(PS1_LINES / clientHeight)
    renderer.setSize(clientWidth, clientHeight)
    camera.aspect = clientWidth / clientHeight
    camera.updateProjectionMatrix()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(container)
  resize()
  applyCamera()

  // --- Bucle y medición ------------------------------------------------------
  const clock = new THREE.Clock()
  let statsWindow = { elapsed: 0, frames: 0, cpuMs: 0 }
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1)
    const started = performance.now()
    if (!drag) view = approachView(view, target, dt)
    cameraGround += (groundAt(view.focus) - cameraGround) * (1 - Math.exp(-4 * dt))
    groundPlane.constant = -cameraGround
    applyCamera()
    placeSun(view.focus, cameraGround)
    villagers.update(dt, view.heading ?? 0)
    renderer.render(scene, camera)
    statsWindow.cpuMs += performance.now() - started
    statsWindow.frames++
    statsWindow.elapsed += dt
    if (statsWindow.elapsed >= 0.5 && options.onStats) {
      const size = renderer.getDrawingBufferSize(new THREE.Vector2())
      options.onStats({
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        frameMs: statsWindow.cpuMs / statsWindow.frames,
        fps: statsWindow.frames / statsWindow.elapsed,
        resolution: `${size.x}×${size.y}`,
      })
      statsWindow = { elapsed: 0, frames: 0, cpuMs: 0 }
    }
  })

  return {
    getView: () => ({ focus: { ...view.focus }, zoom: view.zoom, heading: view.heading }),
    goToMap() {
      target = { ...target, focus: { ...center }, zoom: 0 }
    },
    goToVillage() {
      target = { ...target, focus: { ...village.center }, zoom: VILLAGE_ZOOM }
    },
    rotate,
    dispose() {
      renderer.setAnimationLoop(null)
      villagers.dispose()
      observer.disconnect()
      window.removeEventListener('keydown', onKeyDown)
      canvas.removeEventListener('wheel', onWheel)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerUp)
      canvas.removeEventListener('dblclick', onDoubleClick)
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Line || object instanceof THREE.Sprite) {
          object.geometry.dispose()
          const materials = Array.isArray(object.material) ? object.material : [object.material]
          for (const material of materials) {
            if ('map' in material && material.map instanceof THREE.Texture) material.map.dispose()
            material.dispose()
          }
        }
      })
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}
