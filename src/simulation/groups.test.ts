import { describe, expect, it } from 'vitest'
import type { FactionState } from '../contracts/state.ts'
import { fixtureScenario } from './fixture.ts'
import { removeGroup, stepGroups } from './groups.ts'
import { populationOf } from './measure.ts'
import { advanceMonths, createInitialState } from './step.ts'

const scenario = fixtureScenario()
const start = () => createInitialState(scenario, 1).factions[0]
const withMembers = (id: string, members: number): FactionState => {
  const faction = start()
  return { ...faction, groups: faction.groups.map((g) => (g.id === id ? { ...g, members } : g)) }
}

describe('stepGroups', () => {
  it('parte en dos un grupo grande y conserva su gente', () => {
    const { faction, entries } = stepGroups(scenario, withMembers('loma', 15), 10)
    expect(faction.groups).toHaveLength(4)
    expect(populationOf(faction)).toBe(31)
    const [old, branch] = [faction.groups.find((g) => g.id === 'loma')!, faction.groups.find((g) => g.name === 'Ladera')!]
    expect(old.members + branch.members).toBe(15)
    expect(branch.traits).toEqual(old.traits)
    expect(branch.memories).toEqual(old.memories)
    expect(old.secret).toBe('cortaron-la-soga')
    expect(branch.secret).toBeNull()
    expect(branch.bonds.loma).toBe(50)
    expect(old.bonds[branch.id]).toBe(50)
    expect(faction.groups.find((g) => g.id === 'rio')!.bonds[branch.id]).toBe(10)
    expect(entries.map((e) => e.text)).toEqual(['De los Loma salen los Ladera.'])
  })

  it('cuando se acaban los nombres, numera las ramas', () => {
    const { faction } = stepGroups(scenario, { ...withMembers('loma', 15), nextGroup: 7 }, 10)
    expect(faction.groups.some((g) => g.name === 'Loma 8')).toBe(true)
  })

  it('un grupo sin miembros desaparece y nadie lo recuerda en sus vínculos', () => {
    const { faction, entries } = stepGroups(scenario, withMembers('vado', 0), 10)
    expect(faction.groups.map((g) => g.id)).toEqual(['rio', 'loma'])
    expect(faction.groups.every((g) => !('vado' in g.bonds))).toBe(true)
    expect(entries.map((e) => e.kind)).toEqual(['extincion'])
  })

  it('removeGroup deja igual una comunidad que no tiene ese grupo', () => {
    expect(removeGroup(start(), 'cerro')).toEqual(start())
  })
})

describe('una comunidad sin gente', () => {
  it('queda vacía una sola vez y la partida sigue', () => {
    const doomed = fixtureScenario((raw) => {
      raw.factions[0].start.food = 0
      raw.rules.harvest = raw.rules.harvest.map(() => 0)
      raw.rules.starvation = 1
    })
    const state = advanceMonths(doomed, createInitialState(doomed, 1), 50 * 12)
    expect(state.month).toBe(600)
    expect(state.factions[0].groups).toEqual([])
    expect(state.history.filter((e) => e.kind === 'vacia' && e.factionId === 'norte')).toHaveLength(1)
  })
})
