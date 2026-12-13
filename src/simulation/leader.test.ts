import { describe, expect, it } from 'vitest'
import type { FactionState } from '../contracts/state.ts'
import { fixtureScenario } from './fixture.ts'
import { electLeader, stepLeader, supportOf } from './leader.ts'
import { createInitialState } from './step.ts'

const scenario = fixtureScenario()
const start = (seed = 1) => createInitialState(scenario, seed).factions[0]

/** Todos los demás grupos rechazan al grupo del líder. */
function hated(faction: FactionState): FactionState {
  const target = faction.leader!.groupId
  return { ...faction, groups: faction.groups.map((g) => (g.id === target ? g : { ...g, bonds: { ...g.bonds, [target]: -100 } })) }
}

describe('electLeader', () => {
  it('elige al grupo con mejores rasgos para conducir', () => {
    expect(start().leader!.groupId).toBe('rio')
  })

  it('el vínculo de los demás puede más que los rasgos', () => {
    const faction = start()
    const groups = faction.groups.map((g) => ({ ...g, bonds: { ...g.bonds, rio: -60, loma: 80 } }))
    expect(electLeader(scenario, { ...faction, groups }, 5, 1).leader!.groupId).toBe('loma')
  })

  it('repite el nombre y la edad con la misma semilla', () => {
    expect(start(3).leader).toEqual(start(3).leader)
    expect(new Set(Array.from({ length: 12 }, (_, seed) => start(seed).leader!.name)).size).toBeGreaterThan(1)
  })

  it('nace con una edad dentro del rango del escenario', () => {
    for (let seed = 0; seed < 20; seed++) {
      const age = -start(seed).leader!.bornMonth / 12
      expect(age).toBeGreaterThanOrEqual(30)
      expect(age).toBeLessThanOrEqual(40)
    }
  })

  it('usa todos los nombres antes de repetir el menos reciente', () => {
    let faction = start()
    const names = [faction.leader!.name]
    for (let month = 1; month <= 3; month++) {
      faction = electLeader(scenario, faction, month, 1)
      names.push(faction.leader!.name)
    }
    expect(new Set(names.slice(0, 3)).size).toBe(3)
    expect(names[3]).toBe(names[0])
  })

  it('una comunidad sin grupos no tiene líder', () => {
    expect(electLeader(scenario, { ...start(), groups: [] }, 1, 1).leader).toBeNull()
  })
})

describe('supportOf', () => {
  it('promedia los vínculos con el grupo del líder, y el propio cuenta 50', () => {
    expect(supportOf(scenario, start())).toBeCloseTo((50 + 10 + 10) / 3)
  })

  it('suma la palanca apoyo-lider', () => {
    const linked = fixtureScenario((raw) => raw.conexiones.push({ rasgo: 'firmeza', palanca: 'apoyo-lider', en0: 7, en100: 7 }))
    expect(supportOf(linked, createInitialState(linked, 1).factions[0])).toBeCloseTo((50 + 10 + 10) / 3 + 7)
  })
})

describe('stepLeader', () => {
  it('cuando muere, asume otra persona en el mismo mes', () => {
    const mortal = fixtureScenario((raw) => (raw.lider.mortalidad = [{ desde: 0, anual: 12 }]))
    const before = createInitialState(mortal, 1).factions[0]
    const { faction, entries } = stepLeader(mortal, before, 1, 1)
    expect(entries.map((entry) => entry.kind)).toEqual(['muere', 'asume'])
    expect(faction.leader!.name).not.toBe(before.leader!.name)
  })

  it('el nombre de quien asume no depende de la tirada de la muerte', () => {
    const mortal = fixtureScenario((raw) => (raw.lider.mortalidad = [{ desde: 0, anual: 0.12 }]))
    const names = new Set<string>()
    for (let seed = 1; seed <= 1500; seed++) {
      const result = stepLeader(mortal, { ...createInitialState(mortal, 1).factions[0], usedNames: [] }, 1, seed)
      if (result.entries.length > 0) names.add(result.faction.leader!.name)
    }
    expect(names.size).toBe(3)
  })

  it('sin apoyo, se lo depone al cumplirse los meses y no antes', () => {
    let faction = hated(start())
    for (let month = 1; month <= 5; month++) {
      const result = stepLeader(scenario, faction, month, 1)
      expect(result.entries).toEqual([])
      faction = result.faction
    }
    const { faction: after, entries } = stepLeader(scenario, faction, 6, 1)
    expect(entries.map((entry) => entry.kind)).toEqual(['depuesto', 'asume'])
    expect(after.leader!.groupId).not.toBe('rio')
    expect(after.lowSupportMonths).toBe(0)
  })

  it('si recupera el apoyo, la cuenta vuelve a cero', () => {
    const faction = stepLeader(scenario, hated(start()), 1, 1).faction
    expect(faction.lowSupportMonths).toBe(1)
    expect(stepLeader(scenario, { ...faction, groups: start().groups }, 2, 1).faction.lowSupportMonths).toBe(0)
  })

  it('si su grupo ya no está, asume otro en el mismo mes', () => {
    const faction = start()
    const result = stepLeader(scenario, { ...faction, groups: faction.groups.filter((g) => g.id !== 'rio') }, 4, 1)
    expect(result.entries.map((entry) => entry.kind)).toEqual(['asume'])
    expect(['loma', 'vado']).toContain(result.faction.leader!.groupId)
  })
})
