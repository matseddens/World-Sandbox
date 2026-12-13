import { z } from 'zod'
import type { WorldState } from './state.ts'

/** Velocidades del reloj, en meses simulados por segundo. 12 es un año por segundo. */
export const SPEEDS = [1, 2, 4, 12] as const
export type Speed = (typeof SPEEDS)[number]

const commandSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('iniciar'), seed: z.number().int().min(0).max(0xffffffff), player: z.string().nullable().optional() }),
  z.object({ type: z.literal('pausar') }),
  z.object({ type: z.literal('reanudar') }),
  z.object({ type: z.literal('velocidad'), monthsPerSecond: z.literal(SPEEDS) }),
  z.object({ type: z.literal('avanzar-mes') }),
  z.object({ type: z.literal('avanzar-año') }),
  z.object({ type: z.literal('responder-evento'), eventId: z.string(), optionId: z.string() }),
  z.object({ type: z.literal('fijar-prioridad'), priority: z.enum(['alimento', 'construccion']) }),
])

const requestSchema = z.object({ id: z.number().int(), command: commandSchema })

export type Command = z.infer<typeof commandSchema>
export type CommandRequest = z.infer<typeof requestSchema>

/** Respuesta a un comando: resultado o motivo del rechazo, asociado al ID del pedido. */
export type CommandResponse = { type: 'respuesta'; id: number | null; ok: true } | { type: 'respuesta'; id: number | null; ok: false; error: string }

export interface Snapshot {
  paused: boolean
  speed: Speed
  state: WorldState
}

export type WorkerMessage = CommandResponse | { type: 'instantanea'; snapshot: Snapshot }

export type ParsedRequest = { ok: true; request: CommandRequest } | { ok: false; id: number | null; error: string }

export function parseRequest(input: unknown): ParsedRequest {
  const parsed = requestSchema.safeParse(input)
  if (parsed.success) return { ok: true, request: parsed.data }
  const id =
    typeof input === 'object' && input !== null && 'id' in input && Number.isInteger((input as { id: unknown }).id)
      ? ((input as { id: number }).id)
      : null
  const detail = parsed.error.issues.map((issue) => `${issue.path.join('.') || '(raíz)'}: ${issue.message}`).join('; ')
  return { ok: false, id, error: `Comando inválido: ${detail}` }
}
