import { z } from 'zod'
import { MONTHS_PER_YEAR, type Scenario } from '../contracts/scenario.ts'
import type { Decision, HistoryEntry, ScriptedAnswer, YearSummary } from '../contracts/state.ts'
import { advanceMonths, createInitialState } from '../simulation/step.ts'

/** Lo que queda de una corrida: alcanza para leerla y para volver a correrla. */
export interface RunRecord {
  scenarioId: string
  seed: number
  years: number
  summaries: YearSummary[]
  history: HistoryEntry[]
  decisions: Decision[]
}

/** Corre un mundo de punta a punta sin que nadie juegue. */
export function runOne(scenario: Scenario, seed: number, years: number, script?: readonly ScriptedAnswer[]): RunRecord {
  const { yearSummaries, history, decisions } = advanceMonths(scenario, createInitialState(scenario, seed), years * MONTHS_PER_YEAR, script)
  return { scenarioId: scenario.id, seed, years, summaries: yearSummaries, history, decisions }
}

const answerSchema = z.strictObject({ factionId: z.string(), eventId: z.string(), optionId: z.string(), month: z.number().int().positive().optional() })

/** Lee un archivo de respuestas fijas y revisa que nombren cosas del escenario. */
export function parseScript(scenario: Scenario, input: unknown): ScriptedAnswer[] {
  if (!Array.isArray(input)) throw new Error('Las respuestas tienen que ser una lista.')
  return input.map((item, i) => {
    const fail = (message: string) => new Error(`Respuesta ${i + 1}: ${message}`)
    const parsed = answerSchema.safeParse(item)
    if (!parsed.success) throw fail('falta o sobra algo. Lleva factionId, eventId, optionId y, si hace falta, month.')
    const { factionId, eventId, optionId } = parsed.data
    if (!scenario.factions.some((faction) => faction.id === factionId)) throw fail(`no existe la comunidad "${factionId}".`)
    const event = scenario.eventos.find((candidate) => candidate.id === eventId)
    if (!event) throw fail(`no existe el evento "${eventId}".`)
    if (!event.opciones.some((option) => option.id === optionId)) throw fail(`"${eventId}" no tiene la opción "${optionId}".`)
    return parsed.data
  })
}

/** Dónde se guarda un lote. Un mundo suelto o con respuestas fijas no pisa aquello con lo que se lo quiere comparar. */
export function outputNames(scenarioId: string, { count, first, scripted }: { count: number; first: number; scripted: boolean }): { folder: string; report: string } {
  return {
    folder: scripted ? `${scenarioId}-con-respuestas` : scenarioId,
    report: count === 1 ? `informe-semilla-${first}.html` : 'informe.html',
  }
}
