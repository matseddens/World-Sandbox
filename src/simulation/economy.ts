import { MONTHS_PER_YEAR, type Scenario } from '../contracts/scenario.ts'
import { monthOfYear, type FactionState } from '../contracts/state.ts'
import { leverValue } from './levers.ts'
import { populationOf, round1, roundRandom } from './measure.ts'
import { stream } from './streams.ts'

export interface EconomyResult {
  faction: FactionState
  starved: number
  built: boolean
  /** Factor de cosecha del mes, con su variación. */
  harvest: number
}

/** Un mes de trabajo: producir, comer, nacer, morir y construir. */
export function stepEconomy(scenario: Scenario, faction: FactionState, month: number, seed: number): EconomyResult {
  const { rules } = scenario
  const population = populationOf(faction)
  if (population === 0) return { faction, starved: 0, built: false, harvest: 0 }

  const noise = 1 - rules.harvestNoise + 2 * rules.harvestNoise * stream(seed, month, faction.id, 'cosecha')()
  const harvest = rules.harvest[monthOfYear(month) - 1] * noise
  const capacity = faction.houses * rules.peoplePerHouse
  const builders = countBuilders(scenario, faction, population, capacity)
  const farming = (population - builders) / population

  // Cada grupo aporta al depósito lo que produce, menos lo que esconde.
  const groups = faction.groups.map((group) => {
    const produced = group.members * farming * rules.foodPerWorker * harvest * leverValue(scenario, 'trabajo', group.traits)
    const hidden = produced * leverValue(scenario, 'desvio', group.traits)
    const eats = group.members * rules.foodPerPerson
    return { group, shared: produced - hidden, reserve: group.reserve + hidden, eats, wants: eats * (1 + leverValue(scenario, 'gasto-ritual', group.traits)) }
  })
  const pool = faction.food + groups.reduce((total, entry) => total + entry.shared, 0)
  const wanted = groups.reduce((total, entry) => total + entry.wants, 0)
  const ratio = Math.min(1, pool / wanted)

  // Si el depósito no alcanza se reparte en proporción, y cada uno tapa el faltante con lo suyo.
  const hungerRoll = stream(seed, month, faction.id, 'hambre')
  const fed = groups.map(({ group, reserve, eats, wants }) => {
    const missing = Math.max(0, eats - wants * ratio)
    const own = Math.min(reserve, missing)
    const starved = missing - own > 0 ? Math.min(group.members, roundRandom(((missing - own) / rules.foodPerPerson) * rules.starvation, hungerRoll())) : 0
    return { group, reserve: reserve - own, starved }
  })
  const starved = fed.reduce((total, entry) => total + entry.starved, 0)

  const birthRoll = stream(seed, month, faction.id, 'nacimientos')
  const deathRoll = stream(seed, month, faction.id, 'muertes')
  const mayGrow = population < capacity && starved === 0
  const next = fed.map(({ group, reserve, starved: lost }) => {
    const birthRate = (rules.birthsPerYear * leverValue(scenario, 'nacimientos', group.traits)) / MONTHS_PER_YEAR
    const births = mayGrow ? roundRandom(group.members * birthRate, birthRoll()) : 0
    const deaths = roundRandom((group.members * rules.deathsPerYear) / MONTHS_PER_YEAR, deathRoll())
    const members = Math.max(0, group.members + births - deaths - lost)
    return { ...group, members, reserve: round1(Math.min(reserve, members * rules.foodPerPerson * rules.storageMonths)) }
  })

  const work = faction.buildProgress + builders
  const built = work >= rules.houseCost
  const nextFaction: FactionState = {
    ...faction,
    groups: next,
    houses: faction.houses + (built ? 1 : 0),
    buildProgress: built ? work - rules.houseCost : work,
    hungerMonth: starved > 0 ? month : faction.hungerMonth,
  }
  const room = populationOf(nextFaction) * rules.foodPerPerson * rules.storageMonths
  return { faction: { ...nextFaction, food: round1(Math.min(pool - wanted * ratio, room)) }, starved, built, harvest }
}

/** Con prioridad en construir, más gente y sin esperar a que falte lugar. */
function countBuilders(scenario: Scenario, faction: FactionState, population: number, capacity: number): number {
  const { rules } = scenario
  if (faction.priority === 'construccion') {
    return faction.food > 0 ? Math.max(1, Math.round(population * rules.builderSharePriority)) : 0
  }
  const needsHousing = population >= capacity * rules.buildWhenFull
  const hasReserve = faction.food >= population * rules.foodPerPerson * rules.reserveMonths
  return needsHousing && hasReserve ? Math.max(1, Math.round(population * rules.builderShare)) : 0
}
