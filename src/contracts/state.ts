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

/** Los grupos a los que les pasa un evento. Vacío si le pasa a toda la comunidad. */
export interface EventTarget {
  groupId?: string
  otherId?: string
}

/** Evento que espera la respuesta del jugador. */
export interface PendingEvent {
  factionId: string
  eventId: string
  target: EventTarget
}

export interface ScheduledEvent {
  eventId: string
  month: number
  target: EventTarget
}

/** Respuesta fijada de antemano; sin mes, vale cada vez que ocurra el evento. */
export interface ScriptedAnswer {
  factionId: string
  eventId: string
  optionId: string
  month?: number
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
  scheduled: ScheduledEvent[]
  /** Evento → último mes en que pasó acá. */
  lastEvents: Record<string, number>
}

export type HistoryKind = 'llegada' | 'vivienda' | 'hambre' | 'division' | 'extincion' | 'vacia' | 'asume' | 'muere' | 'depuesto' | 'relevo' | 'evento' | 'omitido'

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
  /** Vacío en los omitidos: son para el registro, no para la línea de tiempo. */
  text: string
  groupId?: string
  eventId?: string
  optionId?: string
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
  leader: string | null
  priority: Priority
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
  /** Comunidad que juega una persona, o null si solo se mira. */
  player: string | null
  /** Mientras haya algo acá, el mes siguiente no puede empezar. */
  pending: PendingEvent | null
  /** Eventos de una sola vez que ya pasaron. */
  onceDone: string[]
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
