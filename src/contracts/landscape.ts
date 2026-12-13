import type { Point } from './geometry.ts'

/**
 * Geografía de un escenario: lo que el mapa no dice porque no cambia reglas
 * (D3), pero que hace reconocible al lugar. La vista la lee y arma el relieve;
 * no sabe qué montaña ni qué río está dibujando.
 */
export interface LandscapeSpec {
  seed: number
  mountains: readonly { summit: Point; height: number; radius: number }[]
  /** Cada río va desde su naciente hasta el mar. width: medio ancho del cauce. */
  rivers: readonly { path: readonly Point[]; width: number }[]
}
