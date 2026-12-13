import { CHARACTER_FRAME } from './art/catalog.ts'

/**
 * Cuentas de píxeles: a qué resolución se dibuja y cuánto mide un personaje.
 * Todo cae en píxeles enteros de la pantalla; si no, al ampliar o al moverse
 * el dibujo se ve borroso y titila.
 */

/** Alto al que se apunta. En pantallas más densas cada píxel dibujado ocupa 2×2, 3×3… */
const TARGET_LINES = 1000
/** Más chico que esto un personaje son puntos sueltos que se prenden y apagan: no se dibuja. */
const MIN_CHARACTER_PIXELS = 12
/** Cerca de la escala justa se dibuja a esa escala, sin perder ni repetir filas. */
const SNAP_RANGE = 0.12

export interface DrawingBuffer {
  width: number
  height: number
  /** Píxeles de pantalla por lado de cada píxel dibujado. Siempre entero. */
  scale: number
}

/** Recibe el tamaño del lienzo en píxeles reales de la pantalla. */
export function drawingBuffer(deviceWidth: number, deviceHeight: number): DrawingBuffer {
  const scale = Math.max(1, Math.round(deviceHeight / TARGET_LINES))
  return { width: Math.ceil(deviceWidth / scale), height: Math.ceil(deviceHeight / scale), scale }
}

/** Alto en píxeles enteros con que se dibuja un personaje; 0 si no conviene dibujarlo. */
export function characterPixels(projected: number): number {
  if (projected < MIN_CHARACTER_PIXELS) return 0
  const times = Math.round(projected / CHARACTER_FRAME.height)
  const exact = times * CHARACTER_FRAME.height
  if (times > 0 && Math.abs(projected - exact) <= exact * SNAP_RANGE) return exact
  return Math.round(projected)
}
