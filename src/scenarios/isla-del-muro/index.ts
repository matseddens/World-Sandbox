import { validateWorldMap, type WorldMap } from '../../contracts/map.ts'
import { validateScenario, type Scenario } from '../../contracts/scenario.ts'
import type { VillageSite } from '../../contracts/village.ts'
import mapJson from './map.json'
import scenarioJson from './scenario.json'

/** Mapa de la isla del muro, validado contra el contrato de mapa. */
export function loadIslaDelMuroMap(): WorldMap {
  const result = validateWorldMap(mapJson)
  if (!result.ok) {
    throw new Error(`El mapa de la isla del muro no es válido:\n${result.errors.join('\n')}`)
  }
  return result.value
}

/** Escenario de la isla del muro: mapa, facciones y reglas, validado. */
export function loadIslaDelMuroScenario(): Scenario {
  const result = validateScenario({ ...scenarioJson, map: mapJson })
  if (!result.ok) {
    throw new Error(`El escenario de la isla del muro no es válido:\n${result.errors.join('\n')}`)
  }
  return result.value
}

/** Aldea de muestra para WS-03, cerca del desembarco del oeste. */
export const aldeaDeMuestra: VillageSite = {
  id: 'aldea-oeste',
  name: 'Aldea del oeste',
  regionId: 'oeste',
  center: { x: -6.6, z: 0 },
  radius: 1.4,
  houses: 7,
  villagers: 8,
  seed: 7,
}
