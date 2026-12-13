import { MONTHS_PER_YEAR, type Scenario } from '../contracts/scenario.ts'
import type { Decision, FactionState, Priority } from '../contracts/state.ts'
import { averageTraits, monthsOfFood, populationOf } from './measure.ts'

/** Cuánto le gusta algo a una comunidad, según su carácter y el de quien la conduce. */
export function affinityScore(scenario: Scenario, faction: FactionState, affinities: Record<string, number>): number {
  const average = averageTraits(faction)
  const leading = faction.groups.find((group) => group.id === faction.leader?.groupId)?.traits ?? average
  const { pesoLider } = scenario.politica
  return Object.entries(affinities).reduce((total, [trait, weight]) => {
    const mixed = pesoLider * leading[trait] + (1 - pesoLider) * average[trait]
    return total + (weight * (mixed - 50)) / 50
  }, 0)
}

/** Con hambre reciente va por el alimento; si no, pesa la reserva, el lugar y el carácter. */
export function choosePriority(scenario: Scenario, faction: FactionState, month: number): Priority {
  if (faction.hungerMonth !== null && month - faction.hungerMonth <= MONTHS_PER_YEAR) return 'alimento'
  const { reservaComoda, construccion } = scenario.politica
  const reserve = (monthsOfFood(faction, scenario.rules) - reservaComoda) / reservaComoda
  const crowding = populationOf(faction) / Math.max(1, faction.houses * scenario.rules.peoplePerHouse) - scenario.rules.buildWhenFull
  return reserve + 2 * crowding + affinityScore(scenario, faction, construccion) > 0 ? 'construccion' : 'alimento'
}

/** La revisa una vez por año y enseguida después de un mes de hambre. */
export function stepPriority(scenario: Scenario, faction: FactionState, month: number): { faction: FactionState; decision: Decision | null } {
  const review = month % MONTHS_PER_YEAR === 0 || faction.hungerMonth === month - 1
  const priority = review ? choosePriority(scenario, faction, month) : faction.priority
  if (priority === faction.priority) return { faction, decision: null }
  return { faction: { ...faction, priority }, decision: { month, factionId: faction.id, by: 'politica', kind: 'prioridad', priority } }
}
