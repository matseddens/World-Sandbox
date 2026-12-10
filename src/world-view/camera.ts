import type { Point } from '../contracts/geometry.ts'

/**
 * Cámara única para las dos escalas. El zoom va de 0 (mapa estratégico) a 1
 * (escena local). La cámara interpola altura e inclinación alrededor del punto
 * enfocado, así el acercamiento conserva la ubicación (BLUEPRINT).
 */
export interface CameraView {
  focus: Point
  zoom: number
}

export interface Vector3Like {
  x: number
  y: number
  z: number
}

/** Altura sobre el suelo y distancia hacia el sur del punto enfocado. */
export const STRATEGIC_RIG = { height: 20, distance: 15 }
export const LOCAL_RIG = { height: 0.9, distance: 1.8 }

const SMOOTHING_RATE = 6

export function clampZoom(zoom: number): number {
  return Math.min(1, Math.max(0, zoom))
}

/** Interpolación geométrica: el movimiento se siente parejo en todas las alturas. */
function geometricLerp(from: number, to: number, t: number): number {
  return from * Math.pow(to / from, t)
}

export function cameraPose(view: CameraView, groundHeight: number): { position: Vector3Like; target: Vector3Like } {
  const t = clampZoom(view.zoom)
  const height = geometricLerp(STRATEGIC_RIG.height, LOCAL_RIG.height, t)
  const distance = geometricLerp(STRATEGIC_RIG.distance, LOCAL_RIG.distance, t)
  const targetHeight = groundHeight * t
  return {
    position: { x: view.focus.x, y: targetHeight + height, z: view.focus.z + distance },
    target: { x: view.focus.x, y: targetHeight, z: view.focus.z },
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
  }
}
