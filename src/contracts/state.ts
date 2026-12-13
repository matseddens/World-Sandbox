/**
 * Estado de la simulación (BLUEPRINT, contrato de estado). Es un dato plano:
 * se puede copiar al Worker, guardar y comparar. El azar sale de la semilla, el
 * mes y el asunto, así que no hace falta guardarlo.
 */
export const STATE_SCHEMA_VERSION = 2

export type Priority = 'alimento' | 'construccion'

/** Un grupo: familia, clan o cuadrilla, según el escenario. */
export interface GroupState {
  id: string
  name: string
  members: number
  /** Rasgo → valor de 0 a 100. */
  traits: Record<string, number>
  /** Recuerdo → interpretación → puntos; cada recuerdo suma 100. */
  memories: Record<string, Record<string, number>>
  /** Grupo de su comunidad u otra comunidad → vínculo de −100 a 100. */
  bonds: Record<string, number>
  /** Comida escondida del depósito común. */
  reserve: number
  secret: string | null
  marks: string[]
  /** Rasgo, recuerdo o vínculo → último mes en que un evento lo movió. */
  stirred: Record<string, number>
}

export interface LeaderState {
  name: string
  /** Negativo si nació antes de que empiece la historia. */
  bornMonth: number
  /** El grupo del que sale; su carácter es el de ese grupo. */
  groupId: string
}

export interface FactionState {
  id: string
  groups: GroupState[]
  /** Depósito común, en raciones de una persona por mes. */
  food: number
  houses: number
  /** Trabajo acumulado para la próxima casa, en personas por mes. */
  buildProgress: number
  priority: Priority
  leader: LeaderState | null
  /** Meses seguidos con poco apoyo al líder. */
  lowSupportMonths: number
  /** Nombres de líder ya usados; el último es el más reciente. */
  usedNames: string[]
  /** Último mes con muertes por hambre. */
  hungerMonth: number | null
  marks: string[]
  /** Cuántos grupos nuevos se formaron: da nombre e ID al próximo. */
  nextGroup: number
}

export type HistoryKind = 'llegada' | 'vivienda' | 'hambre' | 'division' | 'extincion' | 'vacia' | 'asume' | 'muere' | 'depuesto' | 'relevo'

/** Algo que se decidió durante la partida. Con la semilla y esta lista se puede repetir igual. */
export interface Decision {
  month: number
  factionId: string
  by: 'jugador' | 'politica' | 'guion'
  kind: 'evento' | 'prioridad'
  eventId?: string
  optionId?: string
  priority?: Priority
}

/** Entrada del historial. El ID es estable: un guardado no vuelve a dispararla. */
export interface HistoryEntry {
  id: string
  month: number
  kind: HistoryKind
  factionId: string
  text: string
  groupId?: string
}

export interface FactionSummary {
  id: string
  population: number
  groups: number
  food: number
  houses: number
  traits: Record<string, number>
  memories: Record<string, Record<string, number>>
  /** Vínculo medio hacia las otras comunidades; null si no hay otras. */
  bondToOthers: number | null
}

export interface YearSummary {
  year: number
  factions: FactionSummary[]
}

export interface WorldState {
  schemaVersion: typeof STATE_SCHEMA_VERSION
  scenarioId: string
  /** Meses simulados desde el desembarco. */
  month: number
  seed: number
  factions: FactionState[]
  /** Propietario de cada región, o null si nadie la ocupa. */
  regions: Record<string, string | null>
  walls: { id: string; standing: boolean }[]
  decisions: Decision[]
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
