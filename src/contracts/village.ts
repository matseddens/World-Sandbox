import type { Point } from './geometry.ts'

/**
 * Lugar de una aldea en el mapa. Por ahora solo alimenta la aldea de muestra de
 * WS-03; en el hito 2 la cantidad de casas y habitantes vendrá del estado de la
 * simulación.
 */
/** Silueta de las casas de un pueblo: techo largo a dos aguas o choza redonda. */
export type HouseStyle = 'larga' | 'redonda'

export interface VillageSite {
  id: string
  name: string
  regionId: string
  center: Point
  radius: number
  houses: number
  villagers: number
  style: HouseStyle
  /** Color del pueblo, para estandartes y ropa (#rrggbb). */
  color: string
  /** Desembarco del que vienen: hasta ahí llega un camino. */
  landing: Point
  seed: number
}
