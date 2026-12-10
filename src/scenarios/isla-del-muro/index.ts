import { validateWorldMap, type WorldMap } from '../../contracts/map.ts'
import mapJson from './map.json'

/** Mapa de la isla del muro, validado contra el contrato de mapa. */
export function loadIslaDelMuroMap(): WorldMap {
  const result = validateWorldMap(mapJson)
  if (!result.ok) {
    throw new Error(`El mapa de la isla del muro no es válido:\n${result.errors.join('\n')}`)
  }
  return result.value
}
