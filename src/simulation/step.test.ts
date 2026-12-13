import { describe, expect, it } from 'vitest'
import { fixtureScenario } from './fixture.ts'
import { populationOf } from './measure.ts'
import { advanceMonths, createInitialState, stepMonth } from './step.ts'

const scenario = fixtureScenario()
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
  it('arranca en el año 0 con las llegadas, contadas con los textos del escenario', () => {
    const state = createInitialState(scenario, 1)
    expect(state.month).toBe(0)
    expect(state.history.map((entry) => entry.text)).toEqual([
      'Norte llega a el molino.',
      expect.stringMatching(/^(Ana|Beto|Ciro) \(Río\) conduce Norte\.$/),
      'Sur llega a la posta.',
      expect.stringMatching(/^(Dina|Elio|Fede) \(Cerro\) conduce Sur\.$/),
    ])
  })

  it('da a cada comunidad la región de su llegada', () => {
    expect(createInitialState(scenario, 1).regions).toEqual({ arriba: 'norte', abajo: 'sur' })
  })

  it('completa los vínculos que el escenario no escribe', () => {
    const [norte, sur] = createInitialState(scenario, 1).factions
    expect(norte.groups[0].bonds).toEqual({ loma: 10, vado: 10, sur: 0 })
    expect(sur.groups[0].bonds).toEqual({ pinar: 10, cala: 10, norte: -20 })
  })
})

describe('stepMonth', () => {
  it('avanza un mes y no modifica el estado recibido', () => {
    const before = deepFreeze(createInitialState(scenario, 1))
    expect(stepMonth(scenario, before).state.month).toBe(1)
    expect(before.month).toBe(0)
  })

  it('suma al historial los eventos que devuelve', () => {
    let state = createInitialState(scenario, 3)
    for (let i = 0; i < 120; i++) {
      const result = stepMonth(scenario, state)
      expect(result.state.history).toEqual([...state.history, ...result.events])
      state = result.state
    }
    expect(state.history.some((entry) => entry.kind === 'vivienda')).toBe(true)
  })

  it('la política revisa la prioridad una vez por año y anota solo los cambios', () => {
    const state = advanceMonths(scenario, createInitialState(scenario, 1), 240)
    const changes = state.decisions.filter((decision) => decision.factionId === 'norte')
    expect(changes.length).toBeGreaterThan(0)
    expect(changes.every((decision) => decision.by === 'politica' && decision.kind === 'prioridad' && decision.month % 12 === 0)).toBe(true)
    for (let i = 1; i < changes.length; i++) expect(changes[i].priority).not.toBe(changes[i - 1].priority)
  })

  it('deja un resumen al cerrar cada año', () => {
    const state = advanceMonths(scenario, createInitialState(scenario, 1), 12 * 3 + 5)
    expect(state.yearSummaries.map((summary) => summary.year)).toEqual([1, 2, 3])
    expect(state.yearSummaries[0].factions[1].bondToOthers).toBeLessThan(0)
  })

  it('reproduce el mismo estado con la misma semilla, y otro con otra', () => {
    const run = (seed: number) => advanceMonths(scenario, createInitialState(scenario, seed), FIFTY_YEARS)
    expect(run(42)).toEqual(run(42))
    expect(run(42).factions).not.toEqual(run(43).factions)
  })

  it('un año de una vez es lo mismo que doce meses de a uno', () => {
    const start = createInitialState(scenario, 9)
    let monthly = start
    for (let i = 0; i < 12; i++) monthly = stepMonth(scenario, monthly).state
    expect(advanceMonths(scenario, start, 12)).toEqual(monthly)
  })

  it('el estado pasa por JSON sin cambiar', () => {
    const state = advanceMonths(scenario, createInitialState(scenario, 4), 240)
    expect(JSON.parse(JSON.stringify(state))).toEqual(state)
  })

  it('mantiene estados coherentes durante 50 años, con varias semillas', () => {
    const { rules } = scenario
    for (let seed = 1; seed <= 5; seed++) {
      let state = createInitialState(scenario, seed)
      for (let i = 0; i < FIFTY_YEARS; i++) {
        const next = stepMonth(scenario, state).state
        for (const [index, faction] of next.factions.entries()) {
          const population = populationOf(faction)
          expect(Number.isInteger(population)).toBe(true)
          expect(faction.food).toBeGreaterThanOrEqual(0)
          expect(faction.food).toBeLessThanOrEqual(population * rules.foodPerPerson * rules.storageMonths + 0.05)
          expect(faction.houses - state.factions[index].houses).toBeLessThanOrEqual(1)
          expect(faction.buildProgress).toBeLessThan(rules.houseCost)
          for (const group of faction.groups) {
            expect(group.members).toBeGreaterThan(0)
            expect(group.reserve).toBeGreaterThanOrEqual(0)
            expect(Object.values(group.memories.puente).reduce((a, b) => a + b, 0)).toBeCloseTo(100)
          }
        }
        state = next
      }
    }
  })
})
