import * as THREE from 'three'
import type { Point } from '../contracts/geometry.ts'
import type { WorldMap } from '../contracts/map.ts'
import type { VillageSite } from '../contracts/village.ts'
import { approachView, cameraPose, clampZoom, type CameraView } from './camera.ts'
import { layoutVillage } from './layout/village.ts'
import { PS1_LINES } from './ps1.ts'
import type { ViewStyle } from './style.ts'
import { buildTerrain, LAND_HEIGHT, mapCenter } from './terrain.ts'
import { buildPs1Village } from './village/ps1Village.ts'
import { createVillagers } from './village/villagers.ts'
import { buildVoxelVillage, type VoxelVillage } from './village/voxelVillage.ts'

export interface SceneStats {
  style: ViewStyle
  drawCalls: number
  triangles: number
  /** Tiempo de CPU para actualizar y dibujar un cuadro, promedio. */
  frameMs: number
  fps: number
  resolution: string
  voxels: number
}

export interface WorldSceneOptions {
  style: ViewStyle
  village: VillageSite
  initialView?: CameraView
  onStats?: (stats: SceneStats) => void
}

export interface WorldScene {
  dispose(): void
  getView(): CameraView
  goToMap(): void
  goToVillage(): void
  /** Solo en estilo voxel. Devuelve false si no quedan casas en pie. */
  demolishHouse(): boolean
  rebuildVillage(): void
}

const VILLAGE_ZOOM = 0.92
const DOUBLE_CLICK_ZOOM = 0.85
const WHEEL_SENSITIVITY = 0.0012
const DRAG_THRESHOLD_PX = 3

/**
 * Escena del mundo a las dos escalas. Desde el mapa se puede bajar a la aldea
 * con la rueda, el doble clic o el botón, y volver. El mapa y la aldea son la
 * misma escena: el zoom conserva la ubicación.
 */
export function createWorldScene(container: HTMLElement, map: WorldMap, options: WorldSceneOptions): WorldScene {
  const { style, village } = options
  const ps1 = style === 'ps1'

  const renderer = new THREE.WebGLRenderer({ antialias: !ps1 })
  renderer.domElement.style.imageRendering = ps1 ? 'pixelated' : 'auto'
  renderer.domElement.style.display = 'block'
  renderer.domElement.style.touchAction = 'none'
  container.appendChild(renderer.domElement)

  const background = new THREE.Color(0x0d1b24)
  const scene = new THREE.Scene()
  scene.background = background
  const fog = ps1 ? new THREE.Fog(background, 100, 200) : null
  scene.fog = fog

  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 200)

  scene.add(new THREE.HemisphereLight(0xdfe8f0, 0x2a3a44, 1.2))
  const sun = new THREE.DirectionalLight(0xfff1d6, 1.6)
  sun.position.set(6, 12, 4)
  scene.add(sun)

  scene.add(buildTerrain(map, style))

  const region = map.regions.find((r) => r.id === village.regionId)
  if (!region) throw new Error(`La aldea "${village.id}" apunta a la región "${village.regionId}", que no existe.`)
  const layout = layoutVillage(village, region.polygon)
  let voxelVillage: VoxelVillage | null = null
  if (ps1) {
    scene.add(buildPs1Village(layout))
  } else {
    voxelVillage = buildVoxelVillage(layout, village.seed)
    scene.add(voxelVillage.group)
  }
  const villagers = createVillagers(village.villagers, layout.walkPoints, village.seed + 50)
  scene.add(villagers.group)

  // --- Cámara -------------------------------------------------------------
  const center = mapCenter(map)
  let view: CameraView = options.initialView ?? { focus: center, zoom: 0 }
  let target: CameraView = { focus: { ...view.focus }, zoom: view.zoom }

  const applyCamera = () => {
    const pose = cameraPose(view, LAND_HEIGHT)
    camera.position.set(pose.position.x, pose.position.y, pose.position.z)
    camera.lookAt(pose.target.x, pose.target.y, pose.target.z)
    if (fog) {
      const distance = camera.position.distanceTo(new THREE.Vector3(pose.target.x, pose.target.y, pose.target.z))
      fog.near = distance * 2.5
      fog.far = distance * 6
    }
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
    target = { focus: clampFocus(point), zoom: Math.max(target.zoom, DOUBLE_CLICK_ZOOM) }
  }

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
    renderer.setPixelRatio(ps1 ? PS1_LINES / clientHeight : Math.min(window.devicePixelRatio, 2))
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
    applyCamera()
    villagers.update(dt)
    voxelVillage?.update(dt)
    renderer.render(scene, camera)
    statsWindow.cpuMs += performance.now() - started
    statsWindow.frames++
    statsWindow.elapsed += dt
    if (statsWindow.elapsed >= 0.5 && options.onStats) {
      const size = renderer.getDrawingBufferSize(new THREE.Vector2())
      options.onStats({
        style,
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        frameMs: statsWindow.cpuMs / statsWindow.frames,
        fps: statsWindow.frames / statsWindow.elapsed,
        resolution: `${size.x}×${size.y}`,
        voxels: voxelVillage?.voxelCount ?? 0,
      })
      statsWindow = { elapsed: 0, frames: 0, cpuMs: 0 }
    }
  })

  return {
    getView: () => ({ focus: { ...view.focus }, zoom: view.zoom }),
    goToMap() {
      target = { focus: { ...center }, zoom: 0 }
    },
    goToVillage() {
      target = { focus: { ...village.center }, zoom: VILLAGE_ZOOM }
    },
    demolishHouse: () => voxelVillage?.demolishNext() ?? false,
    rebuildVillage: () => voxelVillage?.rebuild(),
    dispose() {
      renderer.setAnimationLoop(null)
      observer.disconnect()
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
