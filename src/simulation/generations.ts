import { MONTHS_PER_YEAR, type Scenario } from '../contracts/scenario.ts'
import type { FactionState, GroupState, HistoryEntry } from '../contracts/state.ts'
import { historyEntry } from './history.ts'
import { averageTraits, clamp } from './measure.ts'
import { stream } from './streams.ts'

/** Cada tantos años manda otra generación: los grupos se parecen más y el pasado pesa menos. */
export function stepGeneration(scenario: Scenario, faction: FactionState, month: number, seed: number): { faction: FactionState; entries: HistoryEntry[] } {
  const { relevo } = scenario
  if (faction.groups.length === 0 || month % (relevo.cadaAños * MONTHS_PER_YEAR) !== 0) return { faction, entries: [] }

  const random = stream(seed, month, faction.id, 'relevo')
  const average = averageTraits(faction)
  const groups = faction.groups.map((group): GroupState => {
    const isFresh = (key: string) => Object.hasOwn(group.stirred, key) && month - group.stirred[key] < relevo.reavivadoAños * MONTHS_PER_YEAR

    const traits: Record<string, number> = {}
    for (const trait of scenario.rasgos) {
      const near = toward(group.traits[trait.id], average[trait.id], relevo.acercamiento)
      const worn = isFresh(`rasgo.${trait.id}`) ? near : toward(near, trait.reposo, trait.desgaste)
      traits[trait.id] = clamp(worn + (2 * random() - 1) * relevo.azar, 0, 100)
    }

    const memories = { ...group.memories }
    for (const memory of scenario.recuerdos) {
      if (isFresh(`recuerdo.${memory.id}`)) continue
      const even = 100 / memory.interpretaciones.length
      memories[memory.id] = Object.fromEntries(Object.entries(group.memories[memory.id]).map(([key, share]) => [key, toward(share, even, memory.desgaste)]))
    }

    const bonds = Object.fromEntries(
      Object.entries(group.bonds).map(([target, bond]) => [target, isFresh(`vinculo.${target}`) ? bond : toward(bond, 0, relevo.desgasteVinculos)]),
    )
    return { ...group, traits, memories, bonds }
  })
  return { faction: { ...faction, groups }, entries: [historyEntry(scenario, 'relevo', faction.id, month)] }
}

function toward(value: number, target: number, share: number): number {
  return value + (target - value) * share
}
