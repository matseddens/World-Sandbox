import type { TextKey } from '../contracts/community.ts'
import { homeRegionOf, MONTHS_PER_YEAR, type Scenario, type ScenarioFaction } from '../contracts/scenario.ts'
import { STATE_SCHEMA_VERSION, yearOf, type FactionState, type FactionSummary, type HistoryEntry, type WorldState } from '../contracts/state.ts'
import { stepEconomy } from './economy.ts'
import { stepGroups } from './groups.ts'
import { averageMemories, averageTraits, bondToOthers, populationOf } from './measure.ts'
import { fillText } from './text.ts'

/** Estado del año 0: cada comunidad acaba de llegar a su región. */
export function createInitialState(scenario: Scenario, seed: number): WorldState {
  const regions: Record<string, string | null> = Object.fromEntries(scenario.map.regions.map((region) => [region.id, null]))
  for (const faction of scenario.factions) regions[homeRegionOf(scenario, faction)] = faction.id

  return {
    schemaVersion: STATE_SCHEMA_VERSION,
    scenarioId: scenario.id,
    month: 0,
    seed: seed >>> 0,
    factions: scenario.factions.map((faction) => initialFaction(scenario, faction)),
    regions,
    walls: scenario.map.walls.map((wall) => ({ id: wall.id, standing: true })),
    history: scenario.factions.map((faction) => {
      const landing = scenario.map.landmarks.find((landmark) => landmark.id === faction.landingId)
      return entry(scenario, 'llegada', faction.id, 0, { lugar: landing?.name ?? faction.landingId })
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
    hungerMonth: null,
    marks: [],
    nextGroup: 0,
  }
}

export interface StepResult {
  state: WorldState
  /** Entradas que este paso sumó al historial. */
  events: HistoryEntry[]
}

/** Un mes de simulación, comunidad por comunidad. No modifica el estado recibido. */
export function stepMonth(scenario: Scenario, state: WorldState): StepResult {
  const month = state.month + 1
  const events: HistoryEntry[] = []

  const factions = state.factions.map((before) => {
    if (before.groups.length === 0) return before

    const economy = stepEconomy(scenario, before, month, state.seed)
    if (economy.starved > 0) events.push(entry(scenario, 'hambre', before.id, month, { muertes: economy.starved }))
    if (economy.built) events.push(entry(scenario, 'vivienda', before.id, month, { cantidad: economy.faction.houses }))

    const grouped = stepGroups(scenario, economy.faction, month)
    events.push(...grouped.entries)
    if (grouped.faction.groups.length === 0) events.push(entry(scenario, 'vacia', before.id, month, {}))
    return grouped.faction
  })

  const yearSummaries =
    month % MONTHS_PER_YEAR === 0 ? [...state.yearSummaries, { year: yearOf(month), factions: factions.map((faction) => summarize(scenario, faction)) }] : state.yearSummaries

  return { state: { ...state, month, factions, history: [...state.history, ...events], yearSummaries }, events }
}

/** Avanza varios meses seguidos; "avanzar un año" son doce pasos. */
export function advanceMonths(scenario: Scenario, state: WorldState, months: number): WorldState {
  let current = state
  for (let i = 0; i < months; i++) current = stepMonth(scenario, current).state
  return current
}

function entry(scenario: Scenario, kind: TextKey, factionId: string, month: number, slots: Record<string, string | number>): HistoryEntry {
  const comunidad = scenario.factions.find((faction) => faction.id === factionId)?.name ?? factionId
  return { id: `${kind}-${factionId}-${month}`, month, kind, factionId, text: fillText(scenario.vocabulario.textos[kind], { comunidad, ...slots }) }
}

function summarize(scenario: Scenario, faction: FactionState): FactionSummary {
  const others = scenario.factions.map((other) => other.id).filter((id) => id !== faction.id)
  return {
    id: faction.id,
    population: populationOf(faction),
    groups: faction.groups.length,
    food: faction.food,
    houses: faction.houses,
    traits: averageTraits(faction),
    memories: averageMemories(faction),
    bondToOthers: bondToOthers(faction, others),
  }
}
