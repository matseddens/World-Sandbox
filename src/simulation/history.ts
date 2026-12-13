import type { TextKey } from '../contracts/community.ts'
import type { Scenario } from '../contracts/scenario.ts'
import type { GroupState, HistoryEntry } from '../contracts/state.ts'
import { fillText } from './text.ts'

interface Details {
  group?: Pick<GroupState, 'id' | 'name'>
  slots?: Record<string, string | number>
}

/** Arma una entrada del historial con el texto que el escenario escribió para ese hecho. */
export function historyEntry(scenario: Scenario, kind: TextKey, factionId: string, month: number, { group, slots }: Details = {}): HistoryEntry {
  const comunidad = scenario.factions.find((faction) => faction.id === factionId)?.name ?? factionId
  const text = fillText(scenario.vocabulario.textos[kind], { comunidad, ...(group && { grupo: group.name }), ...slots })
  return { id: `${kind}-${group?.id ?? factionId}-${month}`, month, kind, factionId, text, ...(group && { groupId: group.id }) }
}
