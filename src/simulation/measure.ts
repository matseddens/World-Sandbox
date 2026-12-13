import type { ScenarioRules } from '../contracts/scenario.ts'
import type { FactionState, GroupState } from '../contracts/state.ts'

/** Medidas que no se guardan: se calculan de los grupos cada vez. */

export function populationOf(faction: FactionState): number {
  return faction.groups.reduce((total, group) => total + group.members, 0)
}

/** Promedio de un valor de los grupos, pesado por miembros; 0 si no hay nadie. */
export function weightedMean(groups: readonly GroupState[], value: (group: GroupState) => number): number {
  let members = 0
  let total = 0
  for (const group of groups) {
    members += group.members
    total += group.members * value(group)
  }
  return members === 0 ? 0 : total / members
}

export function averageTraits(faction: FactionState): Record<string, number> {
  const ids = Object.keys(faction.groups[0]?.traits ?? {})
  return Object.fromEntries(ids.map((id) => [id, weightedMean(faction.groups, (group) => group.traits[id])]))
}

export function averageMemories(faction: FactionState): Record<string, Record<string, number>> {
  const first = faction.groups[0]?.memories ?? {}
  return Object.fromEntries(
    Object.entries(first).map(([memory, shares]) => [
      memory,
      Object.fromEntries(Object.keys(shares).map((key) => [key, weightedMean(faction.groups, (group) => group.memories[memory][key])])),
    ]),
  )
}

/** Vínculo medio de la comunidad con un grupo o con otra comunidad. Nadie opina de sí mismo. */
export function averageBond(faction: FactionState, targetId: string): number {
  return weightedMean(
    faction.groups.filter((group) => group.id !== targetId),
    (group) => group.bonds[targetId] ?? 0,
  )
}

/** Vínculo medio con las otras comunidades; null si no hay otras. */
export function bondToOthers(faction: FactionState, otherIds: readonly string[]): number | null {
  if (otherIds.length === 0) return null
  return otherIds.reduce((total, id) => total + averageBond(faction, id), 0) / otherIds.length
}

export function monthsOfFood(faction: FactionState, rules: ScenarioRules): number {
  const population = populationOf(faction)
  return population === 0 ? 0 : faction.food / (population * rules.foodPerPerson)
}

/** Redondeo al azar: 2.3 da 3 con probabilidad 0.3, así las tasas chicas no se pierden. */
export function roundRandom(value: number, roll: number): number {
  return Math.floor(value + roll)
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}
