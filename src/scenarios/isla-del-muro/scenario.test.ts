import { describe, expect, it } from 'vitest'
import { monthOfYear } from '../../contracts/state.ts'
import { averageTraits, populationOf } from '../../simulation/measure.ts'
import { advanceMonths, createInitialState } from '../../simulation/step.ts'
import { loadIslaDelMuroScenario } from './index.ts'

const scenario = loadIslaDelMuroScenario()

describe('la isla del muro', () => {
  it('arranca con dos comunidades iguales en gente y distintas en carácter', () => {
    const [oeste, este] = createInitialState(scenario, 1).factions
    expect(populationOf(oeste)).toBe(30)
    expect(populationOf(este)).toBe(30)
    expect([oeste.food, oeste.houses]).toEqual([este.food, este.houses])
    expect(averageTraits(oeste)).not.toEqual(averageTraits(este))
  })

  it('deja el muro en pie y las otras regiones sin dueño', () => {
    const state = createInitialState(scenario, 1)
    expect(state.walls.every((wall) => wall.standing)).toBe(true)
    expect(state.regions).toMatchObject({ oeste: 'oeste', este: 'este', noroeste: null })
  })

  it('sin eventos, las dos comunidades llegan vivas y sin dispararse al año 50', () => {
    const quiet = { ...scenario, sorteo: { comun: 0, raro: 0 } }
    const populations: number[] = []
    for (let seed = 1; seed <= 10; seed++) {
      for (const faction of advanceMonths(quiet, createInitialState(quiet, seed), 600).factions) populations.push(populationOf(faction))
    }
    expect(Math.min(...populations)).toBeGreaterThan(0)
    expect(Math.max(...populations)).toBeLessThanOrEqual(250)
    // Lo que se esconde y lo que se ofrenda no puede comerse todo el margen para crecer.
    const mean = populations.reduce((total, value) => total + value, 0) / populations.length
    expect(mean).toBeGreaterThan(60)
  })
})

describe('los eventos de la isla', () => {
  const common = scenario.eventos.filter((event) => !event.raro)
  const runs = Array.from({ length: 30 }, (_, i) => advanceMonths(scenario, createInitialState(scenario, i + 1), 600))

  it('hay para elegir: 12 comunes y 4 raros por lo menos', () => {
    expect(common.length).toBeGreaterThanOrEqual(12)
    expect(scenario.eventos.length - common.length).toBeGreaterThanOrEqual(4)
  })

  it('en 30 corridas, cada evento común pasa en alguna', () => {
    const seen = new Set(runs.flatMap((run) => run.history.map((entry) => (entry.kind === 'evento' ? entry.eventId : undefined))))
    expect(common.map((event) => event.id).filter((id) => !seen.has(id))).toEqual([])
  })

  it('en casi todas sobreviven las dos comunidades', () => {
    const survivors = runs.filter((run) => run.factions.every((faction) => faction.groups.length > 0))
    expect(survivors.length).toBeGreaterThanOrEqual(25)
  })

  it('el verano generoso pasa en verano', () => {
    const months = runs.flatMap((run) => run.history.filter((entry) => entry.eventId === 'verano-generoso').map((entry) => monthOfYear(entry.month)))
    expect(months.length).toBeGreaterThan(20)
    expect(Math.min(...months)).toBeGreaterThanOrEqual(6)
    expect(Math.max(...months)).toBeLessThanOrEqual(9)
  })

  it('ningún efecto decide sobre el muro ni sobre el encuentro', () => {
    const effects = JSON.stringify(scenario.eventos.map((event) => event.opciones.map((option) => option.efectos)))
    expect(effects).not.toMatch(/muro|contacto|encuentro/)
  })

  it('los textos no dejan huecos sin completar', () => {
    for (const entry of runs.flatMap((run) => run.history)) expect(entry.text).not.toMatch(/[{}]|undefined/)
  })
})
