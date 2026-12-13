import type { Scenario } from '../contracts/scenario.ts'
import type { FactionState, GroupState, HistoryEntry } from '../contracts/state.ts'
import { leverValue } from './levers.ts'
import { round1 } from './measure.ts'
import { fillText } from './text.ts'

/** Los grupos sin gente se extinguen y los grandes se parten en dos. */
export function stepGroups(scenario: Scenario, faction: FactionState, month: number): { faction: FactionState; entries: HistoryEntry[] } {
  const entries: HistoryEntry[] = []
  const info = scenario.factions.find((candidate) => candidate.id === faction.id)!
  const { textos } = scenario.vocabulario
  const note = (kind: 'extincion' | 'division', group: GroupState, slots: Record<string, string>) =>
    entries.push({
      id: `${kind}-${group.id}-${month}`,
      month,
      kind,
      factionId: faction.id,
      groupId: group.id,
      text: fillText(textos[kind], { comunidad: info.name, grupo: group.name, ...slots }),
    })

  let current = faction
  for (const group of faction.groups) {
    if (group.members > 0) continue
    current = removeGroup(current, group.id)
    note('extincion', group, {})
  }
  for (const group of current.groups) {
    if (group.members < leverValue(scenario, 'division', group.traits)) continue
    const branch = branchOf(scenario, current, group, info.nombresGrupos)
    current = addBranch(scenario, current, group.id, branch)
    note('division', group, { otro: branch.name })
  }
  return { faction: current, entries }
}

/** Saca un grupo y borra los vínculos que los demás tenían con él. */
export function removeGroup(faction: FactionState, groupId: string): FactionState {
  if (!faction.groups.some((group) => group.id === groupId)) return faction
  const groups = faction.groups
    .filter((group) => group.id !== groupId)
    .map((group) => ({ ...group, bonds: Object.fromEntries(Object.entries(group.bonds).filter(([target]) => target !== groupId)) }))
  return { ...faction, groups }
}

/** La rama hereda carácter, memoria y vínculos. El secreto queda en la casa de origen. */
function branchOf(scenario: Scenario, faction: FactionState, group: GroupState, names: readonly string[]): GroupState {
  return {
    ...group,
    id: `${faction.id}-${faction.nextGroup + 1}`,
    name: names[faction.nextGroup] ?? `${group.name} ${faction.nextGroup + 1}`,
    members: Math.floor(group.members / 2),
    reserve: round1(group.reserve / 2),
    bonds: { ...group.bonds, [group.id]: scenario.grupos.vinculoHermano },
    secret: null,
  }
}

function addBranch(scenario: Scenario, faction: FactionState, originId: string, branch: GroupState): FactionState {
  const groups = faction.groups.map((group) => {
    if (group.id !== originId) return { ...group, bonds: { ...group.bonds, [branch.id]: group.bonds[originId] ?? 0 } }
    return {
      ...group,
      members: group.members - branch.members,
      reserve: round1(group.reserve - branch.reserve),
      bonds: { ...group.bonds, [branch.id]: scenario.grupos.vinculoHermano },
    }
  })
  return { ...faction, groups: [...groups, branch], nextGroup: faction.nextGroup + 1 }
}
