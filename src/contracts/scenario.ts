import { z } from 'zod'
import es from 'zod/v4/locales/es.js'
import {
  generationSchema,
  groupRulesSchema,
  groupSchema,
  leaderSchema,
  leverLinkSchema,
  memorySchema,
  policySchema,
  secretSchema,
  TEXT_SLOTS,
  traitSchema,
  unknownSlots,
  vocabularySchema,
  type TextKey,
} from './community.ts'
import { checkEvents, drawSchema, eventSchema, type Path, type Report } from './events.ts'
import { validateWorldMap, type ValidationResult, type WorldMap } from './map.ts'

/** Versión del formato de escenario. Un cambio requiere migración o rechazo explícito (BLUEPRINT). */
export const SCENARIO_SCHEMA_VERSION = 2

export const MONTHS_PER_YEAR = 12

// Los escenarios se escriben a mano: los errores de forma también van en español.
z.config(es())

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
    food: nonNegative,
    houses: z.number().int().nonnegative(),
  }),
  grupos: z.array(groupSchema).min(1),
  /** Nombres para los grupos que se forman al dividirse otro, en orden. */
  nombresGrupos: z.array(z.string().min(1)),
  nombresLider: z.array(z.string().min(1)).min(1),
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
  /** La misma parte, cuando la comunidad da prioridad a construir. */
  builderSharePriority: share,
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
  /** Años que dura la historia. */
  duracion: z.number().int().positive(),
  map: z.unknown(),
  vocabulario: vocabularySchema,
  rasgos: z.array(traitSchema).min(1),
  recuerdos: z.array(memorySchema),
  conexiones: z.array(leverLinkSchema),
  grupos: groupRulesSchema,
  lider: leaderSchema,
  relevo: generationSchema,
  politica: policySchema,
  secretos: z.array(secretSchema),
  eventos: z.array(eventSchema),
  sorteo: drawSchema,
  factions: z.array(factionSchema).min(1),
  rules: rulesSchema,
})

export type ScenarioFaction = z.infer<typeof factionSchema>
export type ScenarioRules = z.infer<typeof rulesSchema>
export type Scenario = Omit<z.infer<typeof scenarioSchema>, 'map'> & { map: WorldMap }

/**
 * Valida un escenario leído de JSON: la forma, el mapa con su propio
 * validador y las referencias entre sus partes. `sources` dice de qué archivo
 * salió cada parte, para nombrarlo en los errores: `{ 'factions.*.grupos': 'familias.json' }`.
 */
export function validateScenario(input: unknown, sources: Record<string, string> = {}): ValidationResult<Scenario> {
  if (typeof input !== 'object' || input === null) {
    return { ok: false, errors: ['El escenario debe ser un objeto JSON.'] }
  }

  const errors: string[] = []
  const report: Report = (path, message) => {
    const file = sourceOf(path, sources)
    errors.push(`${file ? `${file} › ` : ''}${path.join('.') || '(raíz)'}: ${message}`)
  }

  const parsed = scenarioSchema.safeParse(input)
  if (!parsed.success) {
    for (const issue of parsed.error.issues) report(issue.path.map((part) => (typeof part === 'symbol' ? String(part) : part)), issue.message)
    return { ok: false, errors }
  }

  const map = validateWorldMap(parsed.data.map)
  if (!map.ok) return { ok: false, errors: map.errors.map((error) => `map: ${error}`) }

  const scenario: Scenario = { ...parsed.data, map: map.value }
  checkFactions(scenario, report)
  checkDeclarations(scenario, report)
  checkGroups(scenario, report)
  checkEvents(scenario, report)
  return errors.length === 0 ? { ok: true, value: scenario } : { ok: false, errors }
}

function sourceOf(path: Path, sources: Record<string, string>): string | null {
  for (const [pattern, file] of Object.entries(sources)) {
    if (pattern.split('.').every((part, i) => part === '*' || part === String(path[i]))) return file
  }
  return null
}

function checkFactions(scenario: Scenario, report: Report) {
  const landings = new Set(scenario.map.landmarks.filter((landmark) => landmark.kind === 'landing').map((landmark) => landmark.id))
  const ids = new Set<string>()
  const usedLandings = new Map<string, string>()
  scenario.factions.forEach((faction, i) => {
    if (ids.has(faction.id)) report(['factions', i, 'id'], `Facción repetida: "${faction.id}".`)
    ids.add(faction.id)

    const path = ['factions', i, 'landingId']
    if (!landings.has(faction.landingId)) {
      report(path, `La facción "${faction.id}" desembarca en "${faction.landingId}", que no es un desembarco del mapa.`)
    }
    const other = usedLandings.get(faction.landingId)
    if (other) report(path, `Las facciones "${other}" y "${faction.id}" comparten el desembarco "${faction.landingId}".`)
    usedLandings.set(faction.landingId, faction.id)
  })
}

function checkDeclarations(scenario: Scenario, report: Report) {
  const unique = (list: readonly { id: string }[], path: Path) => {
    const seen = new Set<string>()
    list.forEach((item, i) => {
      if (seen.has(item.id)) report([...path, i, 'id'], `repetido "${item.id}"`)
      seen.add(item.id)
    })
  }
  unique(scenario.rasgos, ['rasgos'])
  unique(scenario.recuerdos, ['recuerdos'])
  unique(scenario.secretos, ['secretos'])
  scenario.recuerdos.forEach((memory, i) => unique(memory.interpretaciones, ['recuerdos', i, 'interpretaciones']))

  const isTrait = (id: string) => scenario.rasgos.some((trait) => trait.id === id)
  scenario.conexiones.forEach((link, i) => {
    if (!isTrait(link.rasgo)) report(['conexiones', i, 'rasgo'], `rasgo sin declarar "${link.rasgo}"`)
  })
  scenario.lider.rasgos.forEach((trait, i) => {
    if (!isTrait(trait)) report(['lider', 'rasgos', i], `rasgo sin declarar "${trait}"`)
  })
  for (const trait of Object.keys(scenario.politica.construccion)) {
    if (!isTrait(trait)) report(['politica', 'construccion', trait], 'rasgo sin declarar')
  }
  const [youngest, oldest] = scenario.lider.edadInicial
  if (youngest > oldest) report(['lider', 'edadInicial'], 'la primera edad tiene que ser la menor')

  for (const key of Object.keys(TEXT_SLOTS) as TextKey[]) {
    for (const slot of unknownSlots(scenario.vocabulario.textos[key], TEXT_SLOTS[key])) {
      report(['vocabulario', 'textos', key], `hueco desconocido {${slot}}; puede usar ${TEXT_SLOTS[key].map((s) => `{${s}}`).join(', ')}`)
    }
  }
}

function checkGroups(scenario: Scenario, report: Report) {
  const factionIds = scenario.factions.map((faction) => faction.id)
  const seen = new Set<string>(factionIds)
  scenario.factions.forEach((faction, f) => {
    const siblings = new Set(faction.grupos.map((group) => group.id))
    faction.grupos.forEach((group, g) => {
      const path = ['factions', f, 'grupos', g]
      if (seen.has(group.id)) report([...path, 'id'], `repetido "${group.id}"`)
      seen.add(group.id)

      checkKeys(group.rasgos, scenario.rasgos, [...path, 'rasgos'], 'rasgo sin declarar', report)
      checkKeys(group.recuerdos, scenario.recuerdos, [...path, 'recuerdos'], 'recuerdo sin declarar', report)
      for (const memory of scenario.recuerdos) {
        const shares = group.recuerdos[memory.id]
        if (!shares) continue
        const memoryPath = [...path, 'recuerdos', memory.id]
        if (!checkKeys(shares, memory.interpretaciones, memoryPath, 'interpretación sin declarar', report)) continue
        const sum = Object.values(shares).reduce((total, value) => total + value, 0)
        if (Math.abs(sum - 100) > 1e-6) report(memoryPath, `suma ${sum} y debe sumar 100`)
      }
      for (const target of Object.keys(group.vinculos ?? {})) {
        const valid = target !== group.id && target !== faction.id && (siblings.has(target) || factionIds.includes(target))
        if (!valid) report([...path, 'vinculos', target], 'no es un grupo de su comunidad ni otra comunidad')
      }
      if (group.secreto && !scenario.secretos.some((secret) => secret.id === group.secreto)) {
        report([...path, 'secreto'], `secreto sin declarar "${group.secreto}"`)
      }
    })
  })
}

/** Las claves de un registro tienen que ser justo las declaradas. */
function checkKeys(record: Record<string, unknown>, declared: readonly { id: string }[], path: Path, unknown: string, report: Report): boolean {
  const missing = declared.filter(({ id }) => !Object.hasOwn(record, id))
  const extra = Object.keys(record).filter((key) => !declared.some(({ id }) => id === key))
  for (const { id } of missing) report([...path, id], 'falta')
  for (const key of extra) report([...path, key], unknown)
  return missing.length + extra.length === 0
}

/** Región de origen de una facción: la de su desembarco. */
export function homeRegionOf(scenario: Scenario, faction: ScenarioFaction): string {
  const landing = scenario.map.landmarks.find((landmark) => landmark.id === faction.landingId)
  if (!landing) throw new Error(`Sin desembarco "${faction.landingId}".`)
  return landing.regionId
}
