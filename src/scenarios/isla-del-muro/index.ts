import { validateWorldMap, type WorldMap } from '../../contracts/map.ts'
import { validateScenario, type Scenario } from '../../contracts/scenario.ts'
import type { LandscapeSpec } from '../../contracts/landscape.ts'
import type { VillageSite } from '../../contracts/village.ts'
import eventosJson from './eventos.json' with { type: 'json' }
import familiasJson from './familias.json' with { type: 'json' }
import mapJson from './map.json' with { type: 'json' }
import rasgosJson from './rasgos.json' with { type: 'json' }
import scenarioJson from './scenario.json' with { type: 'json' }

/** Mapa de la isla del muro, validado contra el contrato de mapa. */
export function loadIslaDelMuroMap(): WorldMap {
  const result = validateWorldMap(mapJson)
  if (!result.ok) {
    throw new Error(`El mapa de la isla del muro no es válido:\n${result.errors.join('\n')}`)
  }
  return result.value
}

const familias: Record<string, object> = familiasJson

/** De qué archivo sale cada parte, para nombrarlo cuando algo está mal escrito. */
const sources = {
  'factions.*.grupos': 'familias.json',
  'factions.*.nombresGrupos': 'familias.json',
  'factions.*.nombresLider': 'familias.json',
  rasgos: 'rasgos.json',
  recuerdos: 'rasgos.json',
  conexiones: 'rasgos.json',
  secretos: 'rasgos.json',
  eventos: 'eventos.json',
  sorteo: 'eventos.json',
}

/** Escenario de la isla del muro: une sus archivos y los valida juntos. */
export function loadIslaDelMuroScenario(): Scenario {
  const factions = scenarioJson.factions.map((faction) => ({ ...faction, ...familias[faction.id] }))
  const result = validateScenario({ ...scenarioJson, ...rasgosJson, ...eventosJson, factions, map: mapJson }, sources)
  if (!result.ok) {
    throw new Error(`El escenario de la isla del muro no es válido:\n${result.errors.join('\n')}`)
  }
  return result.value
}

/** Geografía de la isla: la montaña del Dios en el centro norte, donde termina el muro, y un río por lado. */
export const paisajeIslaDelMuro: LandscapeSpec = {
  seed: 11,
  mountains: [
    { summit: { x: 0.1, z: -3.9 }, height: 3.4, radius: 3.1 },
    { summit: { x: -2.3, z: -4.2 }, height: 1.3, radius: 1.7 },
    { summit: { x: 2.4, z: -3.7 }, height: 1.5, radius: 1.8 },
  ],
  rivers: [
    {
      path: [
        { x: -1.5, z: -2.5 },
        { x: -2.6, z: -1.5 },
        { x: -4.2, z: -1.1 },
        { x: -5.9, z: -1.5 },
        { x: -7.6, z: -0.9 },
        { x: -10.6, z: -1.2 },
      ],
      width: 0.13,
    },
    {
      path: [
        { x: 1.6, z: -2.3 },
        { x: 2.2, z: -0.9 },
        { x: 3.6, z: 0.4 },
        { x: 4.2, z: 2.2 },
        { x: 5.6, z: 3.6 },
        { x: 6.2, z: 6.4 },
      ],
      width: 0.13,
    },
  ],
}

/** Aldeas de muestra, una por pueblo. En el hito 2 saldrán del estado de la simulación. */
export const aldeasDeMuestra: readonly VillageSite[] = [
  {
    id: 'aldea-oeste',
    name: 'Aldea del oeste',
    regionId: 'oeste',
    center: { x: -4, z: 0.6 },
    radius: 1.75,
    houses: 15,
    villagers: 22,
    style: 'larga',
    color: '#c9733f',
    landing: { x: -8.6, z: 0 },
    seed: 7,
  },
  {
    id: 'aldea-este',
    name: 'Aldea del este',
    regionId: 'este',
    center: { x: 5.9, z: -0.4 },
    radius: 1.9,
    houses: 15,
    villagers: 22,
    style: 'redonda',
    color: '#4f78a8',
    landing: { x: 8.6, z: 0.4 },
    seed: 21,
  },
]
