import { homeRegionOf, MONTHS_PER_YEAR, type Scenario, type ScenarioRules } from '../contracts/scenario.ts'
import { STATE_SCHEMA_VERSION, yearOf, type FactionState, type HistoryEntry, type WorldState } from '../contracts/state.ts'
import { stream, type Topic } from './streams.ts'

/** Estado del año 0: cada facción acaba de desembarcar en su región. */
export function createInitialState(scenario: Scenario, seed: number): WorldState {
  const normalized = seed >>> 0
  const regions: Record<string, string | null> = Object.fromEntries(scenario.map.regions.map((region) => [region.id, null]))
  for (const faction of scenario.factions) regions[homeRegionOf(scenario, faction)] = faction.id

  return {
    schemaVersion: STATE_SCHEMA_VERSION,
    scenarioId: scenario.id,
    month: 0,
    seed: normalized,
    factions: scenario.factions.map((faction) => ({
      id: faction.id,
      population: faction.start.population,
      food: faction.start.food,
      houses: faction.start.houses,
      buildProgress: 0,
    })),
    regions,
    walls: scenario.map.walls.map((wall) => ({ id: wall.id, standing: true })),
    history: scenario.factions.map((faction) => {
      const landing = scenario.map.landmarks.find((landmark) => landmark.id === faction.landingId)
      return {
        id: `desembarco-${faction.id}`,
        month: 0,
        kind: 'desembarco' as const,
        factionId: faction.id,
        text: `${faction.name} desembarca: ${landing?.name ?? faction.landingId}.`,
      }
    }),
    yearSummaries: [],
  }
}

export interface StepResult {
  state: WorldState
  /** Entradas que este paso sumó al historial. */
  events: HistoryEntry[]
}

/**
 * Un mes de simulación (BLUEPRINT): producción, consumo, nacimientos,
 * muertes y construcción de cada facción, en el orden del escenario. No
 * modifica el estado recibido.
 */
export function stepMonth(scenario: Scenario, state: WorldState): StepResult {
  const month = state.month + 1
  const harvest = scenario.rules.harvest[state.month % MONTHS_PER_YEAR]
  const events: HistoryEntry[] = []
  const names = new Map(scenario.factions.map((faction) => [faction.id, faction.name]))

  const factions = state.factions.map((faction) => {
    const result = stepFaction(faction, scenario.rules, harvest, (topic) => stream(state.seed, month, faction.id, topic)())
    const name = names.get(faction.id) ?? faction.id
    if (result.starved > 0) {
      events.push({
        id: `hambre-${faction.id}-${month}`,
        month,
        kind: 'hambre',
        factionId: faction.id,
        text: `${name} pasa hambre: ${result.starved} ${result.starved === 1 ? 'muerte' : 'muertes'}.`,
      })
    }
    if (result.faction.houses > faction.houses) {
      events.push({
        id: `casa-${faction.id}-${month}`,
        month,
        kind: 'casa',
        factionId: faction.id,
        text: `${name} termina una casa (${result.faction.houses} en total).`,
      })
    }
    return result.faction
  })

  const yearSummaries =
    month % MONTHS_PER_YEAR === 0
      ? [
          ...state.yearSummaries,
          {
            year: yearOf(month),
            factions: factions.map(({ id, population, food, houses }) => ({ id, population, food, houses })),
          },
        ]
      : state.yearSummaries

  return {
    state: { ...state, month, factions, history: [...state.history, ...events], yearSummaries },
    events,
  }
}

/** Avanza varios meses seguidos; "avanzar un año" son doce pasos. */
export function advanceMonths(scenario: Scenario, state: WorldState, months: number): WorldState {
  let current = state
  for (let i = 0; i < months; i++) current = stepMonth(scenario, current).state
  return current
}

function stepFaction(
  faction: FactionState,
  rules: ScenarioRules,
  harvest: number,
  roll: (topic: Topic) => number,
): { faction: FactionState; starved: number } {
  if (faction.population === 0) return { faction, starved: 0 }

  const consumption = faction.population * rules.foodPerPerson
  const capacity = faction.houses * rules.peoplePerHouse
  const needsHousing = faction.population >= capacity * rules.buildWhenFull
  const hasReserve = faction.food >= consumption * rules.reserveMonths
  const builders = needsHousing && hasReserve ? Math.max(1, Math.round(faction.population * rules.builderShare)) : 0
  const workers = faction.population - builders

  const noise = 1 - rules.harvestNoise + 2 * rules.harvestNoise * roll('cosecha')
  let food = faction.food + workers * rules.foodPerWorker * harvest * noise - consumption

  let starved = 0
  if (food < 0) {
    starved = Math.min(faction.population, roundRandom((-food / rules.foodPerPerson) * rules.starvation, roll('hambre')))
    food = 0
  }

  const births = faction.population < capacity && starved === 0 ? roundRandom((faction.population * rules.birthsPerYear) / MONTHS_PER_YEAR, roll('nacimientos')) : 0
  const deaths = roundRandom((faction.population * rules.deathsPerYear) / MONTHS_PER_YEAR, roll('muertes'))
  const population = Math.max(0, faction.population + births - deaths - starved)

  food = Math.min(food, population * rules.foodPerPerson * rules.storageMonths)

  let houses = faction.houses
  let buildProgress = faction.buildProgress + builders
  if (buildProgress >= rules.houseCost) {
    houses += 1
    buildProgress -= rules.houseCost
  }

  return { faction: { id: faction.id, population, food: round1(food), houses, buildProgress }, starved }
}

/** Redondeo al azar: 2.3 da 3 con probabilidad 0.3, así las tasas chicas no se pierden. */
function roundRandom(value: number, roll: number): number {
  return Math.floor(value + roll)
}

function round1(value: number): number {
  return Math.round(value * 10) / 10
}
