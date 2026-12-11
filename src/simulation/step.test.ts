import { describe, expect, it } from 'vitest'
import { loadIslaDelMuroScenario } from '../scenarios/isla-del-muro/index.ts'
import { advanceMonths, createInitialState, stepMonth } from './step.ts'

const scenario = loadIslaDelMuroScenario()
const FIFTY_YEARS = 50 * 12

/** Congela un objeto y todo lo que contiene, para detectar mutaciones. */
function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    for (const inner of Object.values(value)) deepFreeze(inner)
    Object.freeze(value)
  }
  return value
}

describe('createInitialState', () => {
  it('arranca en el año 0 con los dos desembarcos', () => {
    const state = createInitialState(scenario, 1)
    expect(state.month).toBe(0)
    expect(state.factions.map((faction) => faction.id)).toEqual(['oeste', 'este'])
    expect(state.history.map((entry) => entry.kind)).toEqual(['desembarco', 'desembarco'])
  })

  it('da a cada facción la región de su desembarco y deja el muro en pie', () => {
    const state = createInitialState(scenario, 1)
    expect(state.regions.oeste).toBe('oeste')
    expect(state.regions.este).toBe('este')
    expect(state.regions.noroeste).toBeNull()
    expect(state.walls.every((wall) => wall.standing)).toBe(true)
  })
})

describe('stepMonth', () => {
  it('avanza un mes y no modifica el estado recibido', () => {
    const before = deepFreeze(createInitialState(scenario, 1))
    const { state } = stepMonth(scenario, before)
    expect(state.month).toBe(1)
    expect(before.month).toBe(0)
    expect(state.rng).not.toBe(before.rng)
  })

  it('suma al historial los eventos que devuelve', () => {
    let state = createInitialState(scenario, 3)
    for (let i = 0; i < 120; i++) {
      const result = stepMonth(scenario, state)
      expect(result.state.history).toEqual([...state.history, ...result.events])
      state = result.state
    }
    expect(state.history.some((entry) => entry.kind === 'casa')).toBe(true)
  })

  it('deja un resumen al cerrar cada año', () => {
    const state = advanceMonths(scenario, createInitialState(scenario, 1), 12 * 3 + 5)
    expect(state.yearSummaries.map((summary) => summary.year)).toEqual([1, 2, 3])
  })

  it('reproduce el mismo estado con la misma semilla', () => {
    const a = advanceMonths(scenario, createInitialState(scenario, 42), FIFTY_YEARS)
    const b = advanceMonths(scenario, createInitialState(scenario, 42), FIFTY_YEARS)
    expect(a).toEqual(b)
  })

  it('da historias distintas con semillas distintas', () => {
    const a = advanceMonths(scenario, createInitialState(scenario, 42), FIFTY_YEARS)
    const b = advanceMonths(scenario, createInitialState(scenario, 43), FIFTY_YEARS)
    expect(a.factions).not.toEqual(b.factions)
  })

  it('un año de una vez es lo mismo que doce meses de a uno', () => {
    const start = createInitialState(scenario, 9)
    let monthly = start
    for (let i = 0; i < 12; i++) monthly = stepMonth(scenario, monthly).state
    expect(advanceMonths(scenario, start, 12)).toEqual(monthly)
  })

  it('mantiene estados coherentes durante 50 años, con varias semillas', () => {
    const { rules } = scenario
    for (let seed = 1; seed <= 10; seed++) {
      let state = createInitialState(scenario, seed)
      for (let i = 0; i < FIFTY_YEARS; i++) {
        const next = stepMonth(scenario, state).state
        for (const [index, faction] of next.factions.entries()) {
          const previous = state.factions[index]
          expect(Number.isInteger(faction.population)).toBe(true)
          expect(faction.population).toBeGreaterThanOrEqual(0)
          expect(faction.food).toBeGreaterThanOrEqual(0)
          expect(faction.food).toBeLessThanOrEqual(faction.population * rules.foodPerPerson * rules.storageMonths + 0.05)
          expect(faction.houses).toBeGreaterThanOrEqual(previous.houses)
          expect(faction.houses - previous.houses).toBeLessThanOrEqual(1)
          expect(faction.buildProgress).toBeLessThan(rules.houseCost)
        }
        state = next
      }
      // Con las reglas provisionales de la isla, ninguna comunidad se extingue
      // ni se dispara: crecen entre poco y unas cinco veces en 50 años.
      for (const faction of state.factions) {
        expect(faction.population).toBeGreaterThan(30)
        expect(faction.population).toBeLessThan(200)
      }
    }
  })
})
