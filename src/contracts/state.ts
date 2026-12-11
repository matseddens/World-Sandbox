/**
 * Estado de la simulación (BLUEPRINT, contrato de estado). Es un dato plano:
 * se puede copiar al Worker, guardar y comparar. Todo el azar sale de `rng`.
 */
export const STATE_SCHEMA_VERSION = 1

export interface FactionState {
  id: string
  population: number
  /** Alimento guardado, en raciones de una persona por mes. */
  food: number
  houses: number
  /** Trabajo acumulado para la próxima casa, en personas por mes. */
  buildProgress: number
}

export type HistoryKind = 'desembarco' | 'casa' | 'hambre'

/** Entrada del historial. El ID es estable: un guardado no vuelve a dispararla. */
export interface HistoryEntry {
  id: string
  month: number
  kind: HistoryKind
  factionId: string
  text: string
}

export interface YearSummary {
  year: number
  factions: { id: string; population: number; food: number; houses: number }[]
}

export interface WorldState {
  schemaVersion: typeof STATE_SCHEMA_VERSION
  scenarioId: string
  /** Meses simulados desde el desembarco. */
  month: number
  seed: number
  /** Estado del generador aleatorio (mulberry32). */
  rng: number
  factions: FactionState[]
  /** Propietario de cada región, o null si nadie la ocupa. */
  regions: Record<string, string | null>
  walls: { id: string; standing: boolean }[]
  history: HistoryEntry[]
  yearSummaries: YearSummary[]
}

export function yearOf(month: number): number {
  return Math.floor(month / 12)
}

/** Mes dentro del año, de 1 a 12. */
export function monthOfYear(month: number): number {
  return (month % 12) + 1
}
