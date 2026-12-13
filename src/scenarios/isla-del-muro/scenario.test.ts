import { describe, expect, it } from 'vitest'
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
    const populations: number[] = []
    for (let seed = 1; seed <= 10; seed++) {
      for (const faction of advanceMonths(scenario, createInitialState(scenario, seed), 600).factions) populations.push(populationOf(faction))
    }
    expect(Math.min(...populations)).toBeGreaterThan(0)
    expect(Math.max(...populations)).toBeLessThanOrEqual(250)
    // Lo que se esconde y lo que se ofrenda no puede comerse todo el margen para crecer.
    const mean = populations.reduce((total, value) => total + value, 0) / populations.length
    expect(mean).toBeGreaterThan(60)
  })
})
