import { describe, expect, it } from 'vitest'
import type { WorldState } from '../contracts/state.ts'
import { answerEvent, replay, setPriority, type DecisionResult } from './commands.ts'
import { fixtureScenario } from './fixture.ts'
import { advanceMonths, createInitialState } from './step.ts'

const scenario = fixtureScenario((raw) =>
  Object.assign(raw, {
    sorteo: { comun: 0.3, raro: 0 },
    eventos: ['lluvia', 'viento'].map((id) => ({
      id, toca: 'comunidad', peso: 1, pausa: 6, texto: 'Pasa algo.',
      opciones: [
        { id: 'si', texto: 'Sí.', relato: 'Sí.', efectos: [{ rasgo: 'firmeza', de: 'comunidad', cambia: 3 }] },
        { id: 'no', texto: 'No.', relato: 'No.', efectos: [{ 'meses-de-comida': -1 }] },
      ],
    })),
  }),
)

const ok = (result: DecisionResult): WorldState => {
  if (!result.ok) throw new Error(result.error)
  return result.state
}
const untilEvent = (state: WorldState) => advanceMonths(scenario, state, 600)
const game = () => createInitialState(scenario, 3, 'norte')

describe('answerEvent', () => {
  it('aplica la respuesta en el mismo mes y la anota', () => {
    const waiting = untilEvent(game())
    const { eventId } = waiting.pending!
    const after = ok(answerEvent(scenario, waiting, eventId, 'si'))
    expect(after.pending).toBeNull()
    expect(after.month).toBe(waiting.month)
    expect(after.decisions.at(-1)).toEqual({ month: waiting.month, factionId: 'norte', by: 'jugador', kind: 'evento', eventId, optionId: 'si' })
  })

  it('rechaza responder si nada espera', () => {
    expect(answerEvent(scenario, game(), 'lluvia', 'si')).toEqual({ ok: false, error: 'No hay ningún evento esperando respuesta.' })
  })

  it('rechaza responder dos veces', () => {
    const waiting = untilEvent(game())
    const after = ok(answerEvent(scenario, waiting, waiting.pending!.eventId, 'si'))
    expect(answerEvent(scenario, after, waiting.pending!.eventId, 'si').ok).toBe(false)
  })

  it('rechaza otro evento y una opción que no existe, sin tocar el estado', () => {
    const waiting = untilEvent(game())
    const copy = structuredClone(waiting)
    const { eventId } = waiting.pending!
    expect(answerEvent(scenario, waiting, 'sequia', 'si')).toEqual({ ok: false, error: `El evento que espera respuesta es "${eventId}".` })
    expect(answerEvent(scenario, waiting, eventId, 'huir')).toEqual({ ok: false, error: `El evento "${eventId}" no tiene la opción "huir". Hay: si, no.` })
    expect(waiting).toEqual(copy)
  })
})

describe('setPriority', () => {
  it('la cambia y lo anota; repetirla no anota nada', () => {
    const after = ok(setPriority(scenario, game(), 'construccion'))
    expect(after.factions[0].priority).toBe('construccion')
    expect(after.decisions).toEqual([{ month: 0, factionId: 'norte', by: 'jugador', kind: 'prioridad', priority: 'construccion' }])
    expect(ok(setPriority(scenario, after, 'construccion'))).toBe(after)
  })

  it('rechaza si nadie juega', () => {
    expect(setPriority(scenario, createInitialState(scenario, 3), 'construccion')).toEqual({ ok: false, error: 'Nadie juega una comunidad en esta partida.' })
  })
})

describe('replay', () => {
  it('repite una partida jugada a partir de su registro', () => {
    let state = game()
    const answers = ['no', 'si', 'no']
    for (const [i, answer] of answers.entries()) {
      state = untilEvent(state)
      // La segunda vez cambia la prioridad con el evento todavía esperando.
      if (i === 1) state = ok(setPriority(scenario, state, 'construccion'))
      state = ok(answerEvent(scenario, state, state.pending!.eventId, answer))
    }
    expect(state.decisions.filter((decision) => decision.by === 'jugador')).toHaveLength(4)
    expect(replay(scenario, 3, 'norte', state.decisions, state.month)).toEqual(state)
  })

  it('repite también una partida que quedó esperando', () => {
    const waiting = untilEvent(game())
    expect(replay(scenario, 3, 'norte', waiting.decisions, waiting.month)).toEqual(waiting)
  })

  it('repite las respuestas guionadas', () => {
    const script = [{ factionId: 'sur', eventId: 'lluvia', optionId: 'no' }]
    const state = advanceMonths(scenario, createInitialState(scenario, 3), 120, script)
    expect(state.decisions.some((decision) => decision.by === 'guion')).toBe(true)
    expect(replay(scenario, 3, null, state.decisions, 120)).toEqual(state)
  })

  it('avisa si al registro le falta una respuesta', () => {
    const waiting = untilEvent(game())
    expect(() => replay(scenario, 3, 'norte', [], waiting.month + 1)).toThrow(`Falta la respuesta al evento "${waiting.pending!.eventId}" del mes ${waiting.month}.`)
  })
})
