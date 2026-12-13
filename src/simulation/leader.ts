import { MONTHS_PER_YEAR, type Scenario } from '../contracts/scenario.ts'
import type { FactionState, GroupState, HistoryEntry, LeaderState } from '../contracts/state.ts'
import { historyEntry } from './history.ts'
import { leverValue } from './levers.ts'
import { averageBond, weightedMean } from './measure.ts'
import { stream } from './streams.ts'

/** El vínculo de un grupo con el líder que salió de él. */
export const OWN_GROUP_BOND = 50

/** Pone al frente al grupo con mejor puntaje. `excludedGroupId` no compite, salvo que sea el único. */
export function electLeader(scenario: Scenario, faction: FactionState, month: number, seed: number, excludedGroupId?: string): FactionState {
  const others = faction.groups.filter((group) => group.id !== excludedGroupId)
  const candidates = others.length > 0 ? others : faction.groups
  if (candidates.length === 0) return { ...faction, leader: null, lowSupportMonths: 0 }

  const best = candidates.reduce((top, group) => (candidateScore(scenario, faction, group) > candidateScore(scenario, faction, top) ? group : top))
  const random = stream(seed, month, faction.id, 'lider')
  random() // La primera tirada del mes decide si el líder muere: no puede elegir también el nombre.

  const names = scenario.factions.find((candidate) => candidate.id === faction.id)!.nombresLider
  const free = names.filter((name) => !faction.usedNames.includes(name))
  const name = free.length > 0 ? free[Math.floor(random() * free.length)] : faction.usedNames[0]
  const [youngest, oldest] = scenario.lider.edadInicial
  const age = Math.round((youngest + (oldest - youngest) * random()) * MONTHS_PER_YEAR)
  return {
    ...faction,
    leader: { name, bornMonth: month - age, groupId: best.id },
    lowSupportMonths: 0,
    usedNames: [...faction.usedNames.filter((used) => used !== name), name],
  }
}

function candidateScore(scenario: Scenario, faction: FactionState, group: GroupState): number {
  const { rasgos } = scenario.lider
  const character = rasgos.reduce((total, trait) => total + group.traits[trait], 0) / rasgos.length
  return character + averageBond(faction, group.id) / 2
}

export function ageOf(leader: LeaderState, month: number): number {
  return Math.floor((month - leader.bornMonth) / MONTHS_PER_YEAR)
}

/** Cuánto respalda la comunidad a quien la conduce. */
export function supportOf(scenario: Scenario, faction: FactionState): number {
  const { leader } = faction
  if (!leader) return 0
  return weightedMean(faction.groups, (group) => {
    const bond = group.id === leader.groupId ? OWN_GROUP_BOND : (group.bonds[leader.groupId] ?? 0)
    return bond + leverValue(scenario, 'apoyo-lider', group.traits)
  })
}

/** El mes del líder: puede morir, quedarse sin grupo o perder el apoyo. */
export function stepLeader(scenario: Scenario, faction: FactionState, month: number, seed: number): { faction: FactionState; entries: HistoryEntry[] } {
  const { leader } = faction
  const group = faction.groups.find((candidate) => candidate.id === leader?.groupId)
  if (!leader || !group) return replaceLeader(scenario, faction, month, seed, [])

  const age = ageOf(leader, month)
  const details = { group, slots: { lider: leader.name, edad: age } }
  if (stream(seed, month, faction.id, 'lider')() < yearlyMortality(scenario, age) / MONTHS_PER_YEAR) {
    return replaceLeader(scenario, faction, month, seed, [historyEntry(scenario, 'muere', faction.id, month, details)])
  }

  const lowSupportMonths = supportOf(scenario, faction) < scenario.lider.apoyoMinimo ? faction.lowSupportMonths + 1 : 0
  if (lowSupportMonths >= scenario.lider.mesesSinApoyo) {
    return replaceLeader(scenario, faction, month, seed, [historyEntry(scenario, 'depuesto', faction.id, month, details)], group.id)
  }
  return { faction: { ...faction, lowSupportMonths }, entries: [] }
}

function replaceLeader(scenario: Scenario, faction: FactionState, month: number, seed: number, entries: HistoryEntry[], excludedGroupId?: string) {
  const next = electLeader(scenario, faction, month, seed, excludedGroupId)
  return { faction: next, entries: [...entries, ...leaderEntries(scenario, next, month)] }
}

/** Entrada de quien asume; ninguna si no quedó nadie. */
export function leaderEntries(scenario: Scenario, faction: FactionState, month: number): HistoryEntry[] {
  const group = faction.groups.find((candidate) => candidate.id === faction.leader?.groupId)
  if (!faction.leader || !group) return []
  return [historyEntry(scenario, 'asume', faction.id, month, { group, slots: { lider: faction.leader.name } })]
}

/** Vale el tramo más alto que la edad ya alcanzó. */
function yearlyMortality(scenario: Scenario, age: number): number {
  let reached = { desde: -1, anual: 0 }
  for (const band of scenario.lider.mortalidad) if (age >= band.desde && band.desde > reached.desde) reached = band
  return reached.anual
}
