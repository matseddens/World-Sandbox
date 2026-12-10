import type { Point } from './geometry.ts'

/**
 * Lugar de una aldea en el mapa. Por ahora solo alimenta la aldea de muestra de
 * WS-03; en el hito 2 la cantidad de casas y habitantes vendrá del estado de la
 * simulación.
 */
export interface VillageSite {
  id: string
  name: string
  regionId: string
  center: Point
  radius: number
  houses: number
  villagers: number
  seed: number
}
