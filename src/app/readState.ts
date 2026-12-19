import type { Scenario } from '../contracts/scenario.ts'
import type { FactionState, HistoryEntry, WorldState } from '../contracts/state.ts'
import { eventSlots, findEvent } from '../simulation/events.ts'
import { fillText } from '../simulation/text.ts'

/** Lo que las pantallas leen del estado, sin React, para poder probarlo. */

/** Las omitidas son para el registro, y las viviendas ya se cuentan en la tabla: taparían lo que se decidió. */
const HIDDEN_KINDS: readonly HistoryEntry['kind'][] = ['omitido', 'vivienda']

/** La última entrada que vale la pena leer. */
export function lastShown(history: readonly HistoryEntry[]): HistoryEntry | null {
  return history.findLast((entry) => !HIDDEN_KINDS.includes(entry.kind)) ?? null
}

export function leaderLine(scenario: Scenario, faction: FactionState, month: number): string | null {
  const { leader } = faction
  if (!leader) return null
  const group = faction.groups.find((candidate) => candidate.id === leader.groupId)
  const age = Math.floor((month - leader.bornMonth) / 12)
  return [leader.name, group && `${scenario.vocabulario.grupo.uno} ${group.name}`, `${age} años`].filter(Boolean).join(', ')
}

export interface PendingCard {
  /** Cambia con cada evento: sirve para montar una tarjeta nueva. */
  key: string
  month: number
  community: string
  color: string
  eventId: string
  text: string
  options: { id: string; text: string }[]
}

/** El evento que espera respuesta, con los nombres completos. No trae los efectos: se decide por la historia. */
export function pendingCard(scenario: Scenario, state: WorldState): PendingCard | null {
  const { pending, month } = state
  if (!pending) return null
  const faction = state.factions.find((candidate) => candidate.id === pending.factionId)
  const info = scenario.factions.find((candidate) => candidate.id === pending.factionId)
  if (!faction || !info) return null
  const event = findEvent(scenario, pending.eventId)
  const slots = eventSlots(scenario, faction, pending.target)
  return {
    key: `${pending.eventId}-${month}`,
    month,
    community: info.name,
    color: info.color,
    eventId: event.id,
    text: fillText(event.texto, slots),
    options: event.opciones.map((option) => ({ id: option.id, text: fillText(option.texto, slots) })),
  }
}
