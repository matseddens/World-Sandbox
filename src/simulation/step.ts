import { homeRegionOf, type Scenario, type ScenarioFaction } from '../contracts/scenario.ts'
import { STATE_SCHEMA_VERSION, type Decision, type FactionState, type HistoryEntry, type ScriptedAnswer, type WorldState } from '../contracts/state.ts'
import { stepEconomy } from './economy.ts'
import { stepEvents } from './events.ts'
import { stepGeneration } from './generations.ts'
import { stepGroups } from './groups.ts'
import { historyEntry } from './history.ts'
import { electLeader, leaderEntries, stepLeader } from './leader.ts'
import { stepPriority } from './policy.ts'
import { closeYear } from './summary.ts'

/** Estado del año 0: cada comunidad acaba de llegar a su región. */
export function createInitialState(scenario: Scenario, seed: number, player: string | null = null): WorldState {
  const ids = scenario.factions.map((faction) => faction.id)
  if (player !== null && !ids.includes(player)) throw new Error(`No existe la comunidad "${player}". Hay: ${ids.join(', ')}.`)

  const regions: Record<string, string | null> = Object.fromEntries(scenario.map.regions.map((region) => [region.id, null]))
  for (const faction of scenario.factions) regions[homeRegionOf(scenario, faction)] = faction.id

  const factions = scenario.factions.map((faction) => electLeader(scenario, initialFaction(scenario, faction), 0, seed))
  return {
    schemaVersion: STATE_SCHEMA_VERSION,
    scenarioId: scenario.id,
    month: 0,
    seed: seed >>> 0,
    factions,
    regions,
    walls: scenario.map.walls.map((wall) => ({ id: wall.id, standing: true })),
    player,
    pending: null,
    onceDone: [],
    decisions: [],
    history: scenario.factions.flatMap((faction, i) => {
      const landing = scenario.map.landmarks.find((landmark) => landmark.id === faction.landingId)
      const arrival = historyEntry(scenario, 'llegada', faction.id, 0, { slots: { lugar: landing?.name ?? faction.landingId } })
      return [arrival, ...leaderEntries(scenario, factions[i], 0)]
    }),
    yearSummaries: [],
  }
}

function initialFaction(scenario: Scenario, faction: ScenarioFaction): FactionState {
  const others = scenario.factions.filter((other) => other.id !== faction.id)
  return {
    id: faction.id,
    groups: faction.grupos.map((group) => ({
      id: group.id,
      name: group.nombre,
      members: group.miembros,
      traits: { ...group.rasgos },
      memories: structuredClone(group.recuerdos),
      bonds: {
        ...Object.fromEntries(faction.grupos.filter((other) => other.id !== group.id).map((other) => [other.id, scenario.grupos.vinculoInicial])),
        ...Object.fromEntries(others.map((other) => [other.id, 0])),
        ...group.vinculos,
      },
      reserve: 0,
      secret: group.secreto ?? null,
      marks: [],
      stirred: {},
    })),
    food: faction.start.food,
    houses: faction.start.houses,
    buildProgress: 0,
    priority: 'alimento',
    leader: null,
    lowSupportMonths: 0,
    usedNames: [],
    hungerMonth: null,
    marks: [],
    nextGroup: 0,
    scheduled: [],
    lastEvents: {},
  }
}

export interface StepResult {
  state: WorldState
  /** Entradas que este paso sumó al historial. */
  events: HistoryEntry[]
}

/** Un mes de simulación, comunidad por comunidad, y al final los eventos. No modifica el estado recibido. */
export function stepMonth(scenario: Scenario, state: WorldState, script?: readonly ScriptedAnswer[]): StepResult {
  if (state.pending) throw new Error('Hay un evento esperando respuesta.')
  const month = state.month + 1
  const events: HistoryEntry[] = []
  const decisions: Decision[] = []

  const factions = state.factions.map((before) => {
    if (before.groups.length === 0) return before

    const policy = before.id === state.player ? { faction: before, decision: null } : stepPriority(scenario, before, month)
    if (policy.decision) decisions.push(policy.decision)

    const economy = stepEconomy(scenario, policy.faction, month, state.seed)
    if (economy.starved > 0) events.push(historyEntry(scenario, 'hambre', before.id, month, { slots: { muertes: economy.starved } }))
    if (economy.built) events.push(historyEntry(scenario, 'vivienda', before.id, month, { slots: { cantidad: economy.faction.houses } }))

    const grouped = stepGroups(scenario, economy.faction, month)
    const led = stepLeader(scenario, grouped.faction, month, state.seed)
    const renewed = stepGeneration(scenario, led.faction, month, state.seed)
    events.push(...grouped.entries, ...led.entries, ...renewed.entries)
    if (renewed.faction.groups.length === 0) events.push(historyEntry(scenario, 'vacia', before.id, month))
    return renewed.faction
  })

  const stepped: WorldState = { ...state, month, factions, decisions: [...state.decisions, ...decisions], history: [...state.history, ...events] }
  const next = stepEvents(scenario, stepped, script)
  return { state: next.pending ? next : closeYear(scenario, next), events: next.history.slice(state.history.length) }
}

/** Avanza varios meses seguidos; "avanzar un año" son doce pasos. Se detiene si el jugador tiene que responder. */
export function advanceMonths(scenario: Scenario, state: WorldState, months: number, script?: readonly ScriptedAnswer[]): WorldState {
  let current = state
  for (let i = 0; i < months && !current.pending; i++) current = stepMonth(scenario, current, script).state
  return current
}
