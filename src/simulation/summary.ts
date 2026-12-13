import { MONTHS_PER_YEAR, type Scenario } from '../contracts/scenario.ts'
import { yearOf, type FactionState, type FactionSummary, type WorldState } from '../contracts/state.ts'
import { otherFactionIds } from './conditions.ts'
import { averageMemories, averageTraits, bondToOthers, populationOf } from './measure.ts'

/** Al terminar diciembre, deja el resumen del año. Los demás meses no hace nada. */
export function closeYear(scenario: Scenario, state: WorldState): WorldState {
  if (state.month % MONTHS_PER_YEAR !== 0) return state
  const summary = { year: yearOf(state.month), factions: state.factions.map((faction) => summarize(scenario, faction)) }
  return { ...state, yearSummaries: [...state.yearSummaries, summary] }
}

export function summarize(scenario: Scenario, faction: FactionState): FactionSummary {
  return {
    id: faction.id,
    population: populationOf(faction),
    groups: faction.groups.length,
    food: faction.food,
    houses: faction.houses,
    traits: averageTraits(faction),
    memories: averageMemories(faction),
    bondToOthers: bondToOthers(faction, otherFactionIds(scenario, faction)),
    leader: faction.leader?.name ?? null,
    priority: faction.priority,
  }
}
