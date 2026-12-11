import { describe, expect, it } from 'vitest'
import mapJson from '../scenarios/isla-del-muro/map.json'
import scenarioJson from '../scenarios/isla-del-muro/scenario.json'
import { SCENARIO_SCHEMA_VERSION, validateScenario } from './scenario.ts'

/** Copia del escenario de la isla, con su mapa, para romperla en cada prueba. */
function islandScenario() {
  return structuredClone({ ...scenarioJson, map: mapJson })
}

function expectRejected(input: unknown, fragment: string) {
  const result = validateScenario(input)
  expect(result.ok).toBe(false)
  if (!result.ok) expect(result.errors.join('\n')).toContain(fragment)
}

describe('validateScenario', () => {
  it('acepta el escenario de la isla del muro', () => {
    const result = validateScenario(islandScenario())
    if (!result.ok) throw new Error(result.errors.join('\n'))
    expect(result.value.schemaVersion).toBe(SCENARIO_SCHEMA_VERSION)
    expect(result.value.factions.map((faction) => faction.id)).toEqual(['oeste', 'este'])
  })

  it('rechaza algo que no es un objeto', () => {
    expectRejected('isla', 'objeto JSON')
  })

  it('rechaza otra versión del formato', () => {
    const scenario = islandScenario()
    expectRejected({ ...scenario, schemaVersion: 2 }, 'schemaVersion')
  })

  it('rechaza una facción que desembarca en un lugar que no existe', () => {
    const scenario = islandScenario()
    scenario.factions[1].landingId = 'desembarco-norte'
    expectRejected(scenario, '"desembarco-norte", que no es un desembarco')
  })

  it('rechaza dos facciones en el mismo desembarco', () => {
    const scenario = islandScenario()
    scenario.factions[1].landingId = scenario.factions[0].landingId
    expectRejected(scenario, 'comparten el desembarco')
  })

  it('rechaza IDs de facción repetidos', () => {
    const scenario = islandScenario()
    scenario.factions[1].id = scenario.factions[0].id
    expectRejected(scenario, 'Facción repetida')
  })

  it('rechaza una cosecha que no tiene doce meses', () => {
    const scenario = islandScenario()
    scenario.rules.harvest = scenario.rules.harvest.slice(0, 11)
    expectRejected(scenario, 'rules.harvest')
  })

  it('rechaza un mapa roto y lo señala como parte del escenario', () => {
    const scenario = islandScenario()
    scenario.map.regions[0].neighbors.push('atlantida')
    expectRejected(scenario, 'map: ')
  })
})
