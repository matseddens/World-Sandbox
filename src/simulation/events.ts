import type { EventDef } from '../contracts/events.ts'
import type { Scenario } from '../contracts/scenario.ts'
import type { Decision, EventTarget, FactionState, HistoryEntry, PendingEvent, ScriptedAnswer, WorldState } from '../contracts/state.ts'
import { evaluate } from './conditions.ts'
import { applyEffects } from './effects.ts'
import { averageTraits } from './measure.ts'
import { affinityScore } from './policy.ts'
import { stream } from './streams.ts'
import { closeYear } from './summary.ts'
import { fillText } from './text.ts'

interface Occurrence {
  event: EventDef
  target: EventTarget
}

export function findEvent(scenario: Scenario, eventId: string): EventDef {
  const event = scenario.eventos.find((candidate) => candidate.id === eventId)
  if (!event) throw new Error(`No existe el evento "${eventId}".`)
  return event
}

/** Los eventos del mes, uno por comunidad como mucho. El del jugador queda esperando. */
export function stepEvents(scenario: Scenario, state: WorldState, script?: readonly ScriptedAnswer[]): WorldState {
  let current = state
  for (const { id } of scenario.factions) {
    const due = takeDue(scenario, current, id)
    current = due.state
    const faction = current.factions.find((candidate) => candidate.id === id)!
    const occurrence = due.occurrence ?? pickEvent(scenario, current, faction)
    if (!occurrence) continue

    const { event, target } = occurrence
    current = markOccurred(current, id, event)
    const pending = { factionId: id, eventId: event.id, target }
    if (event.opciones.length === 1) {
      current = resolveEvent(scenario, current, pending, event.opciones[0].id, null)
    } else if (id === state.player) {
      current = { ...current, pending }
    } else {
      const { optionId, by } = chooseOption(scenario, faction, event, state.month, state.seed, script)
      current = resolveEvent(scenario, current, pending, optionId, by)
    }
  }
  return current
}

/** El primer programado que vence y todavía tiene sentido. Los que ya no lo tienen se anotan y se descartan. */
function takeDue(scenario: Scenario, state: WorldState, factionId: string): { state: WorldState; occurrence: Occurrence | null } {
  const faction = state.factions.find((candidate) => candidate.id === factionId)!
  const omitted: HistoryEntry[] = []
  let scheduled = faction.scheduled
  let occurrence: Occurrence | null = null

  for (const due of faction.scheduled.filter((candidate) => candidate.month <= state.month)) {
    scheduled = scheduled.filter((candidate) => candidate !== due)
    const event = findEvent(scenario, due.eventId)
    const target = targetFor(event, due.target)
    const isThere = [target.groupId, target.otherId].every((id) => id === undefined || faction.groups.some((group) => group.id === id))
    const isPossible = faction.groups.length > 0 && isThere && !(event.unaVez && state.onceDone.includes(event.id))
    if (isPossible && (!event.cuando || evaluate(scenario, faction, state.month, target, event.cuando))) {
      occurrence = { event, target }
      break
    }
    omitted.push({
      id: `omitido-${event.id}-${factionId}-${state.month}-${omitted.length}`,
      month: state.month,
      kind: 'omitido',
      factionId,
      text: '',
      eventId: event.id,
    })
  }
  if (scheduled === faction.scheduled) return { state, occurrence }
  const factions = state.factions.map((candidate) => (candidate === faction ? { ...faction, scheduled } : candidate))
  return { state: { ...state, factions, history: [...state.history, ...omitted] }, occurrence }
}

/** Un evento recibe solo los grupos que toca, aunque quien lo programó tuviera más. */
function targetFor(event: EventDef, { groupId, otherId }: EventTarget): EventTarget {
  if (event.toca === 'comunidad') return {}
  return event.toca === 'grupo' ? { groupId } : { groupId, otherId }
}

/** Sortea el evento del mes: primero el mazo raro, después el común. */
export function pickEvent(scenario: Scenario, state: WorldState, faction: FactionState): Occurrence | null {
  if (faction.groups.length === 0) return null
  const random = stream(state.seed, state.month, faction.id, 'evento')
  const isRare = random() < scenario.sorteo.raro
  const isCommon = random() < scenario.sorteo.comun
  return (isRare ? drawFrom(scenario, state, faction, true, random) : null) ?? (isCommon ? drawFrom(scenario, state, faction, false, random) : null)
}

function drawFrom(scenario: Scenario, state: WorldState, faction: FactionState, rare: boolean, random: () => number): Occurrence | null {
  const traits = averageTraits(faction)
  const candidates: { event: EventDef; targets: EventTarget[]; weight: number }[] = []
  for (const event of scenario.eventos) {
    if ((event.raro ?? false) !== rare || (event.unaVez && state.onceDone.includes(event.id))) continue
    if (Object.hasOwn(faction.lastEvents, event.id) && state.month - faction.lastEvents[event.id] < event.pausa) continue
    const { pesoPor } = event
    const weight = event.peso * (pesoPor ? pesoPor.en0 + ((pesoPor.en100 - pesoPor.en0) * traits[pesoPor.rasgo]) / 100 : 1)
    if (weight <= 0) continue
    const targets = possibleTargets(event, faction).filter((target) => !event.cuando || evaluate(scenario, faction, state.month, target, event.cuando))
    if (targets.length > 0) candidates.push({ event, targets, weight })
  }
  if (candidates.length === 0) return null

  let left = random() * candidates.reduce((total, candidate) => total + candidate.weight, 0)
  const chosen = candidates.find((candidate) => (left -= candidate.weight) < 0) ?? candidates[candidates.length - 1]
  return { event: chosen.event, target: chosen.targets[Math.floor(random() * chosen.targets.length)] }
}

function possibleTargets(event: EventDef, faction: FactionState): EventTarget[] {
  if (event.toca === 'comunidad') return [{}]
  if (event.toca === 'grupo') return faction.groups.map((group) => ({ groupId: group.id }))
  return faction.groups.flatMap((group) => faction.groups.filter((other) => other !== group).map((other) => ({ groupId: group.id, otherId: other.id })))
}

function markOccurred(state: WorldState, factionId: string, event: EventDef): WorldState {
  return {
    ...state,
    factions: state.factions.map((faction) => (faction.id === factionId ? { ...faction, lastEvents: { ...faction.lastEvents, [event.id]: state.month } } : faction)),
    onceDone: event.unaVez ? [...state.onceDone, event.id] : state.onceDone,
  }
}

/** Lo que decide una comunidad que nadie juega: lo guionado o, si no hay, lo que le pide su carácter. */
export function chooseOption(
  scenario: Scenario,
  faction: FactionState,
  event: EventDef,
  month: number,
  seed: number,
  script: readonly ScriptedAnswer[] = [],
): { optionId: string; by: 'politica' | 'guion' } {
  const answer = script.find((line) => line.factionId === faction.id && line.eventId === event.id && (line.month === undefined || line.month === month))
  if (answer) {
    if (!event.opciones.some((option) => option.id === answer.optionId)) {
      throw new Error(`El evento "${event.id}" no tiene la opción "${answer.optionId}". Hay: ${event.opciones.map((option) => option.id).join(', ')}.`)
    }
    return { optionId: answer.optionId, by: 'guion' }
  }

  const random = stream(seed, month, faction.id, 'politica')
  let best = { optionId: '', score: -Infinity }
  for (const option of event.opciones) {
    const score = affinityScore(scenario, faction, option.afines ?? {}) + (2 * random() - 1) * scenario.politica.azar
    if (score > best.score) best = { optionId: option.id, score }
  }
  return { optionId: best.optionId, by: 'politica' }
}

/** Aplica la opción elegida. `by` es null cuando no había nada que decidir. */
export function resolveEvent(scenario: Scenario, state: WorldState, pending: PendingEvent, optionId: string, by: Decision['by'] | null): WorldState {
  const { factionId, target } = pending
  const event = findEvent(scenario, pending.eventId)
  const option = event.opciones.find((candidate) => candidate.id === optionId)
  if (!option) throw new Error(`El evento "${event.id}" no tiene la opción "${optionId}".`)

  const { month } = state
  const before = state.factions.find((candidate) => candidate.id === factionId)!
  const { faction, entries } = applyEffects(scenario, before, target, option.efectos, month, state.seed)
  const entry: HistoryEntry = {
    id: `evento-${event.id}-${factionId}-${month}`,
    month,
    kind: 'evento',
    factionId,
    text: fillText(option.relato, eventSlots(scenario, before, target)),
    eventId: event.id,
    optionId,
    ...(target.groupId !== undefined && { groupId: target.groupId }),
  }
  const next: WorldState = {
    ...state,
    factions: state.factions.map((candidate) => (candidate.id === factionId ? faction : candidate)),
    decisions: by ? [...state.decisions, { month, factionId, by, kind: 'evento', eventId: event.id, optionId }] : state.decisions,
    history: [...state.history, entry, ...entries],
  }
  // El mes quedó a medias mientras esperaba al jugador: recién ahora se puede cerrar el año.
  return state.pending?.factionId === factionId ? closeYear(scenario, { ...next, pending: null }) : next
}

/** Con qué se completan los huecos de los textos de un evento. */
export function eventSlots(scenario: Scenario, faction: FactionState, target: EventTarget): Record<string, string> {
  const nameOf = (id?: string) => faction.groups.find((group) => group.id === id)?.name
  const slots = {
    comunidad: scenario.factions.find((candidate) => candidate.id === faction.id)?.name,
    lider: faction.leader?.name,
    grupo: nameOf(target.groupId),
    otro: nameOf(target.otherId),
  }
  return Object.fromEntries(Object.entries(slots).filter((slot): slot is [string, string] => slot[1] !== undefined))
}
