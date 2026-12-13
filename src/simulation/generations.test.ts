import { describe, expect, it } from 'vitest'
import type { FactionState } from '../contracts/state.ts'
import { fixtureScenario } from './fixture.ts'
import { stepGeneration } from './generations.ts'
import { createInitialState } from './step.ts'

const scenario = fixtureScenario()
const RELEVO = 120

function withMemory(stirred: Record<string, number> = {}): FactionState {
  const faction = createInitialState(scenario, 1).factions[0]
  return { ...faction, groups: faction.groups.map((g) => ({ ...g, memories: { puente: { descuido: 90, sabotaje: 5, suerte: 5 } }, stirred })) }
}

describe('stepGeneration', () => {
  it('no cambia nada fuera del relevo', () => {
    const faction = withMemory()
    for (const month of [1, 12, 119, 121]) expect(stepGeneration(scenario, faction, month, 1)).toEqual({ faction, entries: [] })
  })

  it('acerca a los grupos entre sí', () => {
    const spread = (faction: FactionState) => {
      const values = faction.groups.map((g) => g.traits.avaricia)
      return Math.max(...values) - Math.min(...values)
    }
    const { faction, entries } = stepGeneration(scenario, withMemory(), RELEVO, 1)
    expect(spread(faction)).toBeLessThan(80)
    expect(entries.map((entry) => entry.text)).toEqual(['Cambia la generación en Norte.'])
  })

  it('desgasta los recuerdos hacia el reparto parejo', () => {
    const shares = stepGeneration(scenario, withMemory(), RELEVO, 1).faction.groups[0].memories.puente
    expect(shares.descuido).toBeCloseTo(61.67, 1)
    expect(shares.sabotaje).toBeCloseTo(19.17, 1)
    expect(Object.values(shares).reduce((a, b) => a + b, 0)).toBeCloseTo(100)
  })

  it('no desgasta lo que se reavivó hace poco', () => {
    const recent = { 'recuerdo.puente': RELEVO - 12, 'vinculo.sur': RELEVO - 12 }
    const before = withMemory(recent)
    before.groups[0] = { ...before.groups[0], bonds: { ...before.groups[0].bonds, sur: -50 } }
    const after = stepGeneration(scenario, before, RELEVO, 1).faction.groups[0]
    expect(after.memories.puente).toEqual({ descuido: 90, sabotaje: 5, suerte: 5 })
    expect(after.bonds.sur).toBe(-50)
    expect(after.bonds.loma).toBeCloseTo(8)
  })

  it('un rasgo reavivado se acerca a los demás pero no vuelve a su reposo', () => {
    const calm = fixtureScenario((raw) => {
      raw.relevo.azar = 0
      raw.rasgos[0].reposo = 0
      raw.rasgos[0].desgaste = 1
    })
    const faded = stepGeneration(calm, withMemory(), RELEVO, 1).faction.groups[1].traits.avaricia
    const kept = stepGeneration(calm, withMemory({ 'rasgo.avaricia': RELEVO - 1 }), RELEVO, 1).faction.groups[1].traits.avaricia
    expect(faded).toBeCloseTo(0)
    expect(kept).toBeCloseTo(85)
  })
})
