import type { Scenario } from '../contracts/scenario.ts'
import type { Decision, Priority, ScriptedAnswer, WorldState } from '../contracts/state.ts'
import { findEvent, resolveEvent } from './events.ts'
import { createInitialState, stepMonth } from './step.ts'

/** El estado con la decisión aplicada, o el motivo del rechazo; en ese caso no cambió nada. */
export type DecisionResult = { ok: true; state: WorldState } | { ok: false; error: string }

/** Respuesta del jugador al evento que espera. Se aplica en ese mismo mes. */
export function answerEvent(scenario: Scenario, state: WorldState, eventId: string, optionId: string): DecisionResult {
  const { pending } = state
  if (!pending) return { ok: false, error: 'No hay ningún evento esperando respuesta.' }
  if (pending.eventId !== eventId) return { ok: false, error: `El evento que espera respuesta es "${pending.eventId}".` }
  const options = findEvent(scenario, eventId).opciones.map((option) => option.id)
  if (!options.includes(optionId)) return { ok: false, error: `El evento "${eventId}" no tiene la opción "${optionId}". Hay: ${options.join(', ')}.` }
  return { ok: true, state: resolveEvent(scenario, state, pending, optionId, 'jugador') }
}

/** Cambia la prioridad de la comunidad del jugador. Rige desde el mes siguiente. */
export function setPriority(_scenario: Scenario, state: WorldState, priority: Priority): DecisionResult {
  const { player, month } = state
  if (player === null) return { ok: false, error: 'Nadie juega una comunidad en esta partida.' }
  if (state.factions.find((faction) => faction.id === player)?.priority === priority) return { ok: true, state }
  return {
    ok: true,
    state: {
      ...state,
      factions: state.factions.map((faction) => (faction.id === player ? { ...faction, priority } : faction)),
      decisions: [...state.decisions, { month, factionId: player, by: 'jugador', kind: 'prioridad', priority }],
    },
  }
}

/**
 * Vuelve a jugar una partida con su semilla y su registro. Lo que decidió la
 * política no se lee: sale igual solo.
 */
export function replay(scenario: Scenario, seed: number, player: string | null, decisions: readonly Decision[], months: number): WorldState {
  const script = decisions.filter((decision) => decision.by === 'guion' && decision.eventId !== undefined) as (Decision & ScriptedAnswer)[]
  const played = decisions.filter((decision) => decision.by === 'jugador')
  let state = createInitialState(scenario, seed, player)
  for (;;) {
    while (played[0]?.month === state.month) state = apply(scenario, state, played.shift()!)
    if (state.month >= months) return state
    if (state.pending) throw new Error(`Falta la respuesta al evento "${state.pending.eventId}" del mes ${state.month}.`)
    state = stepMonth(scenario, state, script).state
  }
}

function apply(scenario: Scenario, state: WorldState, decision: Decision): WorldState {
  const result = decision.kind === 'prioridad' ? setPriority(scenario, state, decision.priority!) : answerEvent(scenario, state, decision.eventId!, decision.optionId!)
  if (!result.ok) throw new Error(`Mes ${decision.month}: ${result.error}`)
  return result.state
}
