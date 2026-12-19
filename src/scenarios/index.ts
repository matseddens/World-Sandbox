import type { Scenario } from '../contracts/scenario.ts'
import { loadEstacionScenario } from './estacion/index.ts'
import { loadIslaDelMuroScenario } from './isla-del-muro/index.ts'

const loaders: Record<string, () => Scenario> = {
  'isla-del-muro': loadIslaDelMuroScenario,
  estacion: loadEstacionScenario,
}

export const scenarioIds: readonly string[] = Object.keys(loaders)

export function loadScenario(id: string): Scenario {
  if (!Object.hasOwn(loaders, id)) throw new Error(`No existe el escenario "${id}". Hay: ${scenarioIds.join(', ')}.`)
  return loaders[id]()
}
