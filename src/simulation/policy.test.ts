import { describe, expect, it } from 'vitest'
import type { FactionState } from '../contracts/state.ts'
import { fixtureScenario } from './fixture.ts'
import { affinityScore, choosePriority, stepPriority } from './policy.ts'
import { createInitialState } from './step.ts'

const scenario = fixtureScenario()
const start = (): FactionState => createInitialState(scenario, 1).factions[0]
const rich = (): FactionState => ({ ...start(), food: 24 * 8, houses: 4 })

describe('affinityScore', () => {
  it('mezcla al líder con su comunidad', () => {
    // Firmeza: líder 60, comunidad 50 → 0,6 × 60 + 0,4 × 50 = 56.
    expect(affinityScore(scenario, start(), { firmeza: 1 })).toBeCloseTo((56 - 50) / 50)
    expect(affinityScore(scenario, start(), {})).toBe(0)
  })
})

describe('choosePriority', () => {
  it('con comida de sobra y las casas llenas, construye', () => {
    expect(choosePriority(scenario, rich(), 60)).toBe('construccion')
  })

  it('con hambre en el último año, va por el alimento', () => {
    expect(choosePriority(scenario, { ...rich(), hungerMonth: 50 }, 60)).toBe('alimento')
    expect(choosePriority(scenario, { ...rich(), hungerMonth: 40 }, 60)).toBe('construccion')
  })

  it('con poca comida y lugar libre, va por el alimento', () => {
    expect(choosePriority(scenario, { ...start(), food: 24, houses: 10 }, 60)).toBe('alimento')
  })
})

describe('stepPriority', () => {
  it('revisa en los meses múltiplos de 12', () => {
    expect(stepPriority(scenario, rich(), 11)).toEqual({ faction: rich(), decision: null })
    expect(stepPriority(scenario, rich(), 12)).toMatchObject({
      faction: { priority: 'construccion' },
      decision: { month: 12, factionId: 'norte', by: 'politica', kind: 'prioridad', priority: 'construccion' },
    })
  })

  it('revisa enseguida después de un mes de hambre', () => {
    const hungry: FactionState = { ...rich(), priority: 'construccion', hungerMonth: 16 }
    expect(stepPriority(scenario, hungry, 17).faction.priority).toBe('alimento')
  })

  it('no anota nada si la prioridad sigue igual', () => {
    expect(stepPriority(scenario, { ...rich(), priority: 'construccion' }, 24).decision).toBeNull()
  })
})
