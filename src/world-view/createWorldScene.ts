import * as THREE from 'three'
import type { Point } from '../contracts/geometry.ts'
import type { WorldMap } from '../contracts/map.ts'
import type { VillageSite } from '../contracts/village.ts'
import type { LandscapeSpec } from '../contracts/landscape.ts'
import { approachView, CAMERA_FOV_DEGREES, cameraPose, clampZoom, QUARTER_TURN, type CameraView } from './camera.ts'
import { PALETTE } from './art/palette.ts'
import { buildGround, buildMasks } from './island/ground.ts'
import { buildPlants } from './island/plants.ts'
import { createIslandSurface, gridHeightAt, sampleHeights } from './island/surface.ts'
import { createForest, layoutVegetation } from './island/vegetation.ts'
import { buildWall } from './island/wall.ts'
import { buildRivers, buildSea, buildSky } from './island/water.ts'
import { layoutVillage, villagePads } from './layout/village.ts'
import { drawingBuffer } from './pixels.ts'
import { buildSettlement, createBuildingMaterials } from './village/settlement.ts'
import { createVillagers } from './village/villagers.ts'

/** Centro del rectángulo que contiene todas las regiones. */
function mapCenter(map: WorldMap): Point {
  const points = map.regions.flatMap((region) => region.polygon)
  const xs = points.map((p) => p.x)
  const zs = points.map((p) => p.z)
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...zs) + Math.max(...zs)) / 2 }
}

export interface SceneStats {
  drawCalls: number
  triangles: number
  /** Tiempo de CPU para actualizar y dibujar un cuadro, promedio. */
  frameMs: number
  fps: number
  resolution: string
}

export interface WorldSceneOptions {
  landscape: LandscapeSpec
  /** Aldeas a dibujar; la primera es la que enfoca "Ir a la aldea". */
  villages: readonly VillageSite[]
  initialView?: CameraView
  onStats?: (stats: SceneStats) => void
}

export interface WorldScene {
  dispose(): void
  getView(): CameraView
  goToMap(): void
  goToVillage(): void
  /** Alterna entre la vista táctica y la cámara baja con horizonte. */
  toggleHorizon(): void
  /** Gira la vista un cuarto de vuelta: 1 en sentido horario, -1 al revés. */
  rotate(direction: 1 | -1): void
}

const VILLAGE_ZOOM = 0.76
/** Con la cámara baja el encuadre se corre hacia el muro y la montaña. */
const HORIZON_SHIFT = { x: 1, z: 0.3 }
const SHADOW_MAP_SIZE = 2048
/** Medio lado del área con sombras: toda la isla en el mapa, la aldea de cerca. */
const SHADOW_RADIUS = { map: 13, local: 4.5 }
/** Dirección del sol: desde el sudoeste, bajo, al atardecer. */
const SUN_OFFSET = { x: -17, y: 12, z: 12 }
/** Lado de una celda del terreno. */
const GROUND_CELL = 0.07
const LAND_HEIGHT = 0.4
const DOUBLE_CLICK_ZOOM = 0.85
const WHEEL_SENSITIVITY = 0.0012
const DRAG_THRESHOLD_PX = 3

/**
 * Escena del mundo a las dos escalas. Desde el mapa se puede bajar a la aldea
 * con la rueda, el doble clic o el botón, y volver. El mapa y la aldea son la
 * misma escena: el zoom conserva la ubicación.
 */
export function createWorldScene(container: HTMLElement, map: WorldMap, options: WorldSceneOptions): WorldScene {
  const { villages, landscape } = options
  const village = villages[0]

  // Sin suavizado, y cada píxel dibujado ocupa píxeles enteros de la pantalla.
  const renderer = new THREE.WebGLRenderer({ antialias: false })
  // Sombras de borde duro, como pintadas: sin filtrado.
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.BasicShadowMap
  renderer.domElement.style.imageRendering = 'pixelated'
  renderer.domElement.style.display = 'block'
  renderer.domElement.style.touchAction = 'none'
  container.appendChild(renderer.domElement)

  // Bruma cálida: lo lejano se funde en el horizonte.
  const background = new THREE.Color(PALETTE.haze)
  const scene = new THREE.Scene()
  scene.background = background
  const fog = new THREE.Fog(background, 100, 200)
  scene.fog = fog

  const camera = new THREE.PerspectiveCamera(CAMERA_FOV_DEGREES, 1, 0.1, 400)

  // Atardecer: sol bajo y anaranjado, con un relleno violáceo que tiñe las sombras.
  scene.add(new THREE.HemisphereLight(0xa9b2d4, 0x6a5458, 2.0))
  const sun = new THREE.DirectionalLight(0xffc894, 2.7)
  sun.castShadow = true
  sun.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE)
  const shadowCamera = sun.shadow.camera
  shadowCamera.near = 0.1
  shadowCamera.far = 60
  sun.shadow.bias = -0.0008
  scene.add(sun, sun.target)
  // El sol acompaña al foco: así la zona con sombras es siempre la que se mira.
  // Lo que da sombra está quieto: el mapa de sombras se rehace solo si se mueve el foco.
  sun.shadow.autoUpdate = false
  let shadowView: { x: number; z: number; zoom: number } | null = null
  const placeSun = (focus: Point, ground: number, zoom: number) => {
    if (shadowView && Math.hypot(focus.x - shadowView.x, focus.z - shadowView.z) < 0.01 && Math.abs(zoom - shadowView.zoom) < 0.002) return
    shadowView = { x: focus.x, z: focus.z, zoom }
    sun.shadow.needsUpdate = true
    const radius = SHADOW_RADIUS.map * Math.pow(SHADOW_RADIUS.local / SHADOW_RADIUS.map, zoom)
    if (Math.abs(shadowCamera.right - radius) > 0.01) {
      shadowCamera.left = shadowCamera.bottom = -radius
      shadowCamera.right = shadowCamera.top = radius
      shadowCamera.updateProjectionMatrix()
      sun.shadow.normalBias = radius * 0.005
    }
    sun.position.set(focus.x + SUN_OFFSET.x, ground + SUN_OFFSET.y, focus.z + SUN_OFFSET.z)
    sun.target.position.set(focus.x, ground, focus.z)
  }

  // La isla es una sola superficie: terreno, aldeas, muro y gente leen la misma altura.
  const surface = createIslandSurface(map, landscape)
  const layouts = villages.map((site) => {
    const region = map.regions.find((r) => r.id === site.regionId)
    if (!region) throw new Error(`La aldea "${site.id}" apunta a la región "${site.regionId}", que no existe.`)
    return layoutVillage(site, region.polygon, surface)
  })
  const grid = sampleHeights(surface, GROUND_CELL, layouts.flatMap(villagePads))
  const groundAt = (point: Point) => gridHeightAt(grid, point)
  const forest = createForest(landscape.seed)
  const masks = buildMasks(surface, layouts, forest, landscape.seed)
  const sky = buildSky()
  const sea = buildSea(masks)
  for (const object of [sky, sea]) object.userData.noShadow = true
  scene.add(sky, sea, buildGround(grid, masks), buildRivers(surface.rivers))
  scene.add(buildPlants(layoutVegetation(map, surface, forest, layouts, landscape.seed), groundAt))
  for (const wall of map.walls) scene.add(buildWall(wall, surface, groundAt))
  const materials = createBuildingMaterials()
  villages.forEach((site, i) => scene.add(buildSettlement(site, layouts[i], materials, groundAt)))
  const villagers = villages.map((site, i) => createVillagers(site, layouts[i].walks, groundAt))
  for (const group of villagers) scene.add(group.group)
  scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || object.userData.flatShadow || object.userData.noShadow) return
    object.castShadow = true
    object.receiveShadow = true
  })

  // --- Cámara -------------------------------------------------------------
  const center = mapCenter(map)
  let view: CameraView = options.initialView ?? { focus: center, zoom: 0 }
  let target: CameraView = { focus: { ...view.focus }, zoom: view.zoom, heading: view.heading ?? 0, tilt: view.tilt ?? 0 }

  // La cámara sigue la altura del suelo con suavizado, para no saltar en cada escalón.
  let cameraGround = groundAt(view.focus)
  const applyCamera = () => {
    const pose = cameraPose(view, cameraGround, camera.aspect)
    camera.position.set(pose.position.x, pose.position.y, pose.position.z)
    camera.lookAt(pose.target.x, pose.target.y, pose.target.z)
    const distance = camera.position.distanceTo(new THREE.Vector3(pose.target.x, pose.target.y, pose.target.z))
    const tilt = view.tilt ?? 0
    fog.near = distance * 1.1
    fog.far = distance * (3.6 + 1.6 * tilt)
    if (Math.abs(camera.fov - pose.fov) > 0.01) {
      camera.fov = pose.fov
      camera.updateProjectionMatrix()
    }
    sky.position.copy(camera.position)
    camera.updateMatrixWorld()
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
  const toggleHorizon = () => {
    const low = (target.tilt ?? 0) < 0.5
    target = low
      ? { heading: 0, tilt: 1, zoom: 1, focus: { x: village.center.x + HORIZON_SHIFT.x, z: village.center.z + HORIZON_SHIFT.z } }
      : { ...target, tilt: 0, zoom: VILLAGE_ZOOM, focus: { ...village.center } }
  }
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const key = event.key.toLowerCase()
    if (key === 'h') toggleHorizon()
    else if (key === 'q') rotate(-1)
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
  const resolution = new THREE.Vector2()
  const resize = (entries?: readonly ResizeObserverEntry[]) => {
    const exact = entries?.at(-1)?.devicePixelContentBoxSize?.[0]
    // La densidad sale de la misma medida que el tamaño: `devicePixelRatio` puede no coincidir al imitar un teléfono.
    const ratio = exact && container.clientWidth > 0 ? exact.inlineSize / container.clientWidth : window.devicePixelRatio
    const width = exact?.inlineSize ?? Math.round(container.clientWidth * ratio)
    const height = exact?.blockSize ?? Math.round(container.clientHeight * ratio)
    if (width === 0 || height === 0) return
    const buffer = drawingBuffer(width, height)
    renderer.setSize(buffer.width, buffer.height, false)
    canvas.style.width = `${(buffer.width * buffer.scale) / ratio}px`
    canvas.style.height = `${(buffer.height * buffer.scale) / ratio}px`
    renderer.getDrawingBufferSize(resolution)
    camera.aspect = buffer.width / buffer.height
    camera.updateProjectionMatrix()
  }
  const observer = new ResizeObserver(resize)
  try {
    observer.observe(container, { box: 'device-pixel-content-box' })
  } catch {
    // Safari no informa píxeles reales: se calculan con la densidad de pantalla.
    observer.observe(container)
  }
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
    placeSun(view.focus, cameraGround, view.zoom)
    // Con la cámara baja es natural que una casa tape a quien está detrás.
    const eye = { camera, heading: view.heading ?? 0, resolution, showHidden: (view.tilt ?? 0) < 0.5 }
    for (const group of villagers) group.update(dt, eye)
    renderer.render(scene, camera)
    statsWindow.cpuMs += performance.now() - started
    statsWindow.frames++
    statsWindow.elapsed += dt
    if (statsWindow.elapsed >= 0.5 && options.onStats) {
      options.onStats({
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        frameMs: statsWindow.cpuMs / statsWindow.frames,
        fps: statsWindow.frames / statsWindow.elapsed,
        resolution: `${resolution.x}×${resolution.y}`,
      })
      statsWindow = { elapsed: 0, frames: 0, cpuMs: 0 }
    }
  })

  return {
    getView: () => ({ focus: { ...view.focus }, zoom: view.zoom, heading: view.heading, tilt: view.tilt }),
    goToMap() {
      target = { ...target, focus: { ...center }, zoom: 0, tilt: 0 }
    },
    goToVillage() {
      target = { ...target, focus: { ...village.center }, zoom: VILLAGE_ZOOM, tilt: 0 }
    },
    rotate,
    toggleHorizon,
    dispose() {
      renderer.setAnimationLoop(null)
      for (const group of villagers) group.dispose()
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
