import type { Point } from '../contracts/geometry.ts'
import { CHARACTER_FRAME, CHARACTER_WORLD_HEIGHT } from './art/catalog.ts'
import { PS1_LINES } from './ps1.ts'

/**
 * Cámara única para las dos escalas. El zoom va de 0 (mapa estratégico) a 1
 * (escena local). La cámara interpola altura e inclinación alrededor del punto
 * enfocado, así el acercamiento conserva la ubicación (BLUEPRINT).
 */
export interface CameraView {
  focus: Point
  zoom: number
  /**
   * Giro alrededor del foco, en radianes. 0: la cámara mira al norte desde el
   * sur. Gira de a cuartos de vuelta, como en un juego táctico.
   */
  heading?: number
  /** De 0 (vista táctica, desde arriba) a 1 (cámara baja, con horizonte y cielo). */
  tilt?: number
}

export const QUARTER_TURN = Math.PI / 2

export interface Vector3Like {
  x: number
  y: number
  z: number
}

/**
 * Campo de visión vertical. Angosto para que la vista local se parezca a una
 * isométrica: los sprites cambian poco de tamaño entre el frente y el fondo.
 */
export const CAMERA_FOV_DEGREES = 25

/** Líneas de pantalla que ocupa un objeto de cierto alto, mirado de frente a cierta distancia. */
export function projectedPixels(worldHeight: number, distance: number, lines: number, fovDegrees = CAMERA_FOV_DEGREES): number {
  const visibleHeight = 2 * distance * Math.tan((fovDegrees * Math.PI) / 360)
  return (worldHeight / visibleHeight) * lines
}

/** Distancia a la que un objeto de cierto alto ocupa la cantidad de líneas pedida. */
function distanceForPixels(worldHeight: number, pixels: number, lines: number): number {
  return (worldHeight * lines) / (pixels * 2 * Math.tan((CAMERA_FOV_DEGREES * Math.PI) / 360))
}

/** Cámara baja: cerca del suelo, abierta y apenas inclinada, para que entren la montaña y el cielo. */
export const HORIZON_RIG = { height: 1.15, distance: 3.5, fov: 40, pitch: 0.1 }

const LOCAL_PITCH = Math.PI / 6
// En zoom 1 cada píxel de un personaje cae en un píxel de pantalla, como en FFT.
const LOCAL_DISTANCE = distanceForPixels(CHARACTER_WORLD_HEIGHT, CHARACTER_FRAME.height, PS1_LINES)

/** Altura sobre el suelo y distancia hacia el sur del punto enfocado. */
export const STRATEGIC_RIG = { height: 28, distance: 22 }
export const LOCAL_RIG = { height: LOCAL_DISTANCE * Math.sin(LOCAL_PITCH), distance: LOCAL_DISTANCE * Math.cos(LOCAL_PITCH) }

const SMOOTHING_RATE = 6

export function clampZoom(zoom: number): number {
  return Math.min(1, Math.max(0, zoom))
}

/** Interpolación geométrica: el movimiento se siente parejo en todas las alturas. */
function geometricLerp(from: number, to: number, t: number): number {
  return from * Math.pow(to / from, t)
}

/** Proporción de pantalla para la que está pensada la vista de mapa; en una más angosta la cámara se aleja. */
const MAP_ASPECT = 1.6

export function cameraPose(view: CameraView, groundHeight: number, aspect = MAP_ASPECT): { position: Vector3Like; target: Vector3Like; fov: number } {
  const t = clampZoom(view.zoom)
  // La cámara baja solo tiene sentido de cerca: al alejarse vuelve a la vista de mapa.
  const tilt = clampZoom(view.tilt ?? 0) * t * t
  const back = Math.max(1, MAP_ASPECT / aspect)
  const height = geometricLerp(geometricLerp(STRATEGIC_RIG.height * back, LOCAL_RIG.height, t), HORIZON_RIG.height, tilt)
  const distance = geometricLerp(geometricLerp(STRATEGIC_RIG.distance * back, LOCAL_RIG.distance, t), HORIZON_RIG.distance, tilt)
  const targetHeight = groundHeight * t
  const lookHeight = height - distance * Math.tan(HORIZON_RIG.pitch)
  const heading = view.heading ?? 0
  return {
    position: {
      x: view.focus.x + Math.sin(heading) * distance,
      y: targetHeight + height,
      z: view.focus.z + Math.cos(heading) * distance,
    },
    target: { x: view.focus.x, y: targetHeight + lookHeight * tilt, z: view.focus.z },
    fov: CAMERA_FOV_DEGREES + (HORIZON_RIG.fov - CAMERA_FOV_DEGREES) * tilt,
  }
}

/** Acerca la vista actual a la vista objetivo con suavizado exponencial. */
export function approachView(current: CameraView, target: CameraView, deltaSeconds: number): CameraView {
  const k = 1 - Math.exp(-SMOOTHING_RATE * deltaSeconds)
  return {
    focus: {
      x: current.focus.x + (target.focus.x - current.focus.x) * k,
      z: current.focus.z + (target.focus.z - current.focus.z) * k,
    },
    zoom: current.zoom + (target.zoom - current.zoom) * k,
    tilt: (current.tilt ?? 0) + ((target.tilt ?? 0) - (current.tilt ?? 0)) * k,
    heading: (current.heading ?? 0) + ((target.heading ?? 0) - (current.heading ?? 0)) * k,
  }
}

/**
 * Cómo se ve en pantalla un movimiento sobre el plano: si va hacia la derecha
 * y si viene hacia la cámara. Sirve para elegir y espejar el sprite.
 */
export function screenDirection(heading: number, move: Point): { right: boolean; towardCamera: boolean } {
  const right = move.x * Math.cos(heading) - move.z * Math.sin(heading)
  const toward = move.x * Math.sin(heading) + move.z * Math.cos(heading)
  return { right: right > 1e-9, towardCamera: toward > 1e-9 }
}
