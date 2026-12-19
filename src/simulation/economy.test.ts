import { describe, expect, it } from 'vitest'
import { monthOfYear, type FactionState } from '../contracts/state.ts'
import { stepEconomy } from './economy.ts'
import { fixtureScenario } from './fixture.ts'
import { createInitialState } from './step.ts'

const start = (scenario = fixtureScenario()) => createInitialState(scenario, 1).factions[0]

function run(scenario = fixtureScenario(), faction: FactionState = start(scenario), months = 12) {
  let current = faction
  for (let month = 1; month <= months; month++) current = stepEconomy(scenario, current, month, 1).faction
  return current
}

describe('stepEconomy', () => {
  it('los grupos avaros juntan reserva y los que comparten no', () => {
    const { groups } = run()
    expect(groups.find((g) => g.id === 'rio')!.reserve).toBe(0)
    expect(groups.find((g) => g.id === 'loma')!.reserve).toBeGreaterThan(5)
  })

  it('sin comida, la reserva propia salva al grupo que la tiene', () => {
    const scenario = fixtureScenario((raw) => {
      raw.rules.harvest = raw.rules.harvest.map(() => 0)
      raw.rules.starvation = 1
      raw.rules.deathsPerYear = 0
    })
    const faction = start(scenario)
    const hungry = { ...faction, food: 0, groups: faction.groups.map((g) => ({ ...g, reserve: g.id === 'loma' ? 100 : 0 })) }
    const result = stepEconomy(scenario, hungry, 1, 1)
    expect(result.faction.groups.map((g) => [g.id, g.members])).toEqual([['rio', 0], ['loma', 8], ['vado', 0]])
    expect(result.starved).toBe(16)
    expect(result.faction.hungerMonth).toBe(1)
  })

  it('dar prioridad a construir deja más viviendas', () => {
    const scenario = fixtureScenario()
    const building = run(scenario, { ...start(scenario), priority: 'construccion' }, 120)
    const farming = run(scenario, { ...start(scenario), priority: 'alimento' }, 120)
    expect(building.houses).toBeGreaterThan(farming.houses)
  })

  it('el gasto ritual vacía antes el depósito', () => {
    const ritual = fixtureScenario((raw) => raw.conexiones.push({ rasgo: 'firmeza', palanca: 'gasto-ritual', en0: 0.2, en100: 0.2 }))
    expect(run(ritual, start(ritual), 3).food).toBeLessThan(run(fixtureScenario(), start(), 3).food)
  })

  it('no toca una comunidad sin gente', () => {
    const empty = { ...start(), groups: [] }
    expect(stepEconomy(fixtureScenario(), empty, 1, 1)).toEqual({ faction: empty, starved: 0, built: false, harvest: 0 })
  })

  it('la cosecha no depende de la prioridad', () => {
    const scenario = fixtureScenario()
    for (let month = 1; month <= 24; month++) {
      const a = stepEconomy(scenario, { ...start(scenario), priority: 'alimento' }, month, 5)
      const b = stepEconomy(scenario, { ...start(scenario), priority: 'construccion' }, month, 5)
      expect(a.harvest).toBe(b.harvest)
    }
  })
})

describe('el calendario de la cosecha', () => {
  it('la cosecha de un mes es la que el escenario escribió para el mes que se ve en pantalla', () => {
    const scenario = fixtureScenario((raw) => {
      raw.rules.harvest = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
      raw.rules.harvestNoise = 0
    })
    const { factions } = createInitialState(scenario, 1)
    for (const month of [1, 6, 11, 12, 23]) expect(stepEconomy(scenario, factions[0], month, 1).harvest).toBe(monthOfYear(month))
  })
})
