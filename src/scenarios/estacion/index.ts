import { validateScenario, type Scenario } from '../../contracts/scenario.ts'
import eventosJson from './eventos.json' with { type: 'json' }
import mapJson from './map.json' with { type: 'json' }
import scenarioJson from './scenario.json' with { type: 'json' }

/** La estación: escenario chico para probar el motor. Solo se corre en lote, sin vista 3D. */
export function loadEstacionScenario(): Scenario {
  const result = validateScenario({ ...scenarioJson, ...eventosJson, map: mapJson }, { eventos: 'eventos.json', sorteo: 'eventos.json' })
  if (!result.ok) {
    throw new Error(`El escenario de la estación no es válido:\n${result.errors.join('\n')}`)
  }
  return result.value
}
