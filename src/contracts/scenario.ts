import { z } from 'zod'
import { validateWorldMap, type ValidationResult, type WorldMap } from './map.ts'

/** Versión del formato de escenario. Un cambio requiere migración o rechazo explícito (BLUEPRINT). */
export const SCENARIO_SCHEMA_VERSION = 1

export const MONTHS_PER_YEAR = 12

const positive = z.number().finite().positive()
const nonNegative = z.number().finite().nonnegative()
const share = z.number().finite().min(0).max(1)

const factionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  /** Desembarco del mapa donde llega la facción; su región es la de origen. */
  landingId: z.string().min(1),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'debe ser un color #rrggbb'),
  start: z.object({
    population: z.number().int().positive(),
    food: nonNegative,
    houses: z.number().int().nonnegative(),
  }),
})

/**
 * Reglas del paso mensual. Los valores de la isla son provisionales: se
 * ajustan en el segundo hito (SPECS, primer ciclo jugable).
 */
const rulesSchema = z.object({
  /** Alimento que come una persona por mes. */
  foodPerPerson: positive,
  /** Alimento que produce una persona que trabaja la tierra, en un mes de cosecha media. */
  foodPerWorker: positive,
  /** Factor de cosecha de cada mes del año; 1 es un mes medio. */
  harvest: z.array(nonNegative).length(MONTHS_PER_YEAR),
  /** Variación de la cosecha entre meses: 0.15 es ±15 %. */
  harvestNoise: share,
  peoplePerHouse: z.number().int().positive(),
  /** Trabajo, en personas por mes, que cuesta una casa. */
  houseCost: positive,
  /** Parte de la población que construye cuando hace falta vivienda. */
  builderShare: share,
  /** Se construye cuando la población llega a esta parte de la capacidad de las casas. */
  buildWhenFull: positive,
  /** Meses de consumo guardados que hacen falta para sacar gente del campo y construir. */
  reserveMonths: nonNegative,
  /** Meses de consumo que entran en los depósitos; lo que sobra se pierde. */
  storageMonths: positive,
  birthsPerYear: share,
  deathsPerYear: share,
  /** Parte del déficit de alimento, en raciones, que se convierte en muertes. */
  starvation: share,
})

const scenarioSchema = z.object({
  schemaVersion: z.literal(SCENARIO_SCHEMA_VERSION),
  id: z.string().min(1),
  name: z.string().min(1),
  map: z.unknown(),
  factions: z.array(factionSchema).min(1),
  rules: rulesSchema,
})

export type ScenarioFaction = z.infer<typeof factionSchema>
export type ScenarioRules = z.infer<typeof rulesSchema>
export type Scenario = Omit<z.infer<typeof scenarioSchema>, 'map'> & { map: WorldMap }

/**
 * Valida un escenario leído de JSON: la forma, el mapa con su propio
 * validador y las referencias entre facciones y mapa.
 */
export function validateScenario(input: unknown): ValidationResult<Scenario> {
  if (typeof input !== 'object' || input === null) {
    return { ok: false, errors: ['El escenario debe ser un objeto JSON.'] }
  }

  const parsed = scenarioSchema.safeParse(input)
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((issue) => `${issue.path.join('.') || '(raíz)'}: ${issue.message}`),
    }
  }

  const map = validateWorldMap(parsed.data.map)
  if (!map.ok) return { ok: false, errors: map.errors.map((error) => `map: ${error}`) }

  const scenario: Scenario = { ...parsed.data, map: map.value }
  const errors = checkReferences(scenario)
  return errors.length === 0 ? { ok: true, value: scenario } : { ok: false, errors }
}

function checkReferences(scenario: Scenario): string[] {
  const errors: string[] = []
  const landings = new Map(
    scenario.map.landmarks.filter((landmark) => landmark.kind === 'landing').map((landmark) => [landmark.id, landmark]),
  )

  const ids = new Set<string>()
  const usedLandings = new Map<string, string>()
  for (const faction of scenario.factions) {
    if (ids.has(faction.id)) errors.push(`Facción repetida: "${faction.id}".`)
    ids.add(faction.id)

    if (!landings.has(faction.landingId)) {
      errors.push(`La facción "${faction.id}" desembarca en "${faction.landingId}", que no es un desembarco del mapa.`)
    }
    const other = usedLandings.get(faction.landingId)
    if (other) errors.push(`Las facciones "${other}" y "${faction.id}" comparten el desembarco "${faction.landingId}".`)
    usedLandings.set(faction.landingId, faction.id)
  }

  return errors
}

/** Región de origen de una facción: la de su desembarco. */
export function homeRegionOf(scenario: Scenario, faction: ScenarioFaction): string {
  const landing = scenario.map.landmarks.find((landmark) => landmark.id === faction.landingId)
  if (!landing) throw new Error(`Sin desembarco "${faction.landingId}".`)
  return landing.regionId
}
