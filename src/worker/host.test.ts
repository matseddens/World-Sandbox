import { describe, expect, it } from 'vitest'
import type { Command, Snapshot, WorkerMessage } from '../contracts/messages.ts'
import { loadIslaDelMuroScenario } from '../scenarios/isla-del-muro/index.ts'
import { fixtureScenario } from '../simulation/fixture.ts'
import { createSimulationHost, type Ticker } from './host.ts'

const island = loadIslaDelMuroScenario()

/** Reloj manual: la prueba decide cuándo pasa un intervalo. */
function manualTicker() {
  let active: { intervalMs: number; tick: () => void } | null = null
  const ticker: Ticker = {
    start(intervalMs, tick) {
      const entry = { intervalMs, tick }
      active = entry
      return () => {
        if (active === entry) active = null
      }
    },
  }
  return {
    ticker,
    get intervalMs() {
      return active?.intervalMs ?? null
    },
    tick(times = 1) {
      for (let i = 0; i < times; i++) active?.tick()
    },
  }
}

function setup(scenario = island) {
  const messages: WorkerMessage[] = []
  const clock = manualTicker()
  const host = createSimulationHost(scenario, (message) => messages.push(message), clock.ticker)
  let nextId = 1
  const send = (command: Command) => host.handle({ id: nextId++, command })
  const last = (): Snapshot => {
    const snapshots = messages.filter((message) => message.type === 'instantanea')
    return snapshots[snapshots.length - 1].snapshot
  }
  return { host, clock, send, last, messages }
}

describe('host de la simulación', () => {
  it('iniciar crea la partida en el año 0, en pausa', () => {
    const { send, last } = setup()
    expect(send({ type: 'iniciar', seed: 5 })).toEqual({ type: 'respuesta', id: 1, ok: true })
    expect(last().state.month).toBe(0)
    expect(last().paused).toBe(true)
  })

  it('avanzar un mes y avanzar un año suman 1 y 12 meses', () => {
    const { send, last } = setup()
    send({ type: 'iniciar', seed: 5 })
    send({ type: 'avanzar-mes' })
    expect(last().state.month).toBe(1)
    send({ type: 'avanzar-año' })
    expect(last().state.month).toBe(13)
  })

  it('reanudar hace correr el reloj y pausar lo detiene', () => {
    const { send, last, clock } = setup()
    send({ type: 'iniciar', seed: 5 })
    clock.tick(3)
    expect(last().state.month).toBe(0)

    send({ type: 'reanudar' })
    expect(last().paused).toBe(false)
    clock.tick(3)
    expect(last().state.month).toBe(3)

    send({ type: 'pausar' })
    clock.tick(3)
    expect(last().state.month).toBe(3)
    expect(last().paused).toBe(true)
  })

  it('la velocidad cambia el intervalo del reloj, no el resultado', () => {
    const { send, clock, last } = setup()
    send({ type: 'iniciar', seed: 5 })
    send({ type: 'reanudar' })
    expect(clock.intervalMs).toBe(1000)
    send({ type: 'velocidad', monthsPerSecond: 12 })
    expect(clock.intervalMs).toBeCloseTo(1000 / 12)
    expect(last().speed).toBe(12)
    clock.tick(24)

    const other = setup()
    other.send({ type: 'iniciar', seed: 5 })
    other.send({ type: 'avanzar-año' })
    other.send({ type: 'avanzar-año' })
    expect(last().state).toEqual(other.last().state)
  })

  it('la misma semilla y los mismos comandos dan el mismo estado', () => {
    const run = () => {
      const { send, last, clock } = setup()
      send({ type: 'iniciar', seed: 77 })
      send({ type: 'reanudar' })
      clock.tick(7)
      send({ type: 'velocidad', monthsPerSecond: 4 })
      clock.tick(30)
      send({ type: 'pausar' })
      send({ type: 'avanzar-año' })
      return last().state
    }
    expect(run()).toEqual(run())
  })

  it('rechaza los comandos antes de iniciar, sin publicar nada', () => {
    const { host, messages } = setup()
    const response = host.handle({ id: 4, command: { type: 'avanzar-mes' } })
    expect(response).toEqual({ type: 'respuesta', id: 4, ok: false, error: 'No hay partida iniciada.' })
    expect(messages).toEqual([])
  })

  it('rechaza una velocidad que no existe y no cambia el estado', () => {
    const { host, send, last, messages, clock } = setup()
    send({ type: 'iniciar', seed: 5 })
    send({ type: 'reanudar' })
    const count = messages.length
    const response = host.handle({ id: 9, command: { type: 'velocidad', monthsPerSecond: 3 } })
    expect(response.ok).toBe(false)
    expect(response.id).toBe(9)
    expect(messages.length).toBe(count)
    expect(last().speed).toBe(1)
    expect(clock.intervalMs).toBe(1000)
  })

  it('rechaza un comando desconocido o un pedido sin forma', () => {
    const { host } = setup()
    const unknown = host.handle({ id: 2, command: { type: 'volar' } })
    expect(unknown.ok).toBe(false)
    expect(unknown.id).toBe(2)
    const malformed = host.handle('avanzar')
    expect(malformed).toMatchObject({ ok: false, id: null })
  })

  it('iniciar de nuevo vuelve al año 0 y pausa', () => {
    const { send, last, clock } = setup()
    send({ type: 'iniciar', seed: 5 })
    send({ type: 'reanudar' })
    clock.tick(5)
    send({ type: 'iniciar', seed: 6 })
    expect(last().state.month).toBe(0)
    expect(last().state.seed).toBe(6)
    expect(clock.intervalMs).toBeNull()
  })
})

describe('host con jugador', () => {
  /** Un evento para cada comunidad, en el mes 3 y cada 10 meses. */
  const scenario = fixtureScenario((raw) =>
    Object.assign(raw, {
      sorteo: { comun: 1, raro: 0 },
      eventos: [
        {
          id: 'lluvia', toca: 'comunidad', cuando: { dato: 'meses-desde-el-inicio', mayor: 2 }, peso: 1, pausa: 10, texto: 'Llueve.',
          opciones: [{ id: 'si', texto: 'Sí.', relato: 'Sí.', efectos: [] }, { id: 'no', texto: 'No.', relato: 'No.', efectos: [] }],
        },
      ],
    }),
  )
  const answer: Command = { type: 'responder-evento', eventId: 'lluvia', optionId: 'si' }

  it('el reloj espera la respuesta y después sigue solo', () => {
    const { send, last, clock } = setup(scenario)
    send({ type: 'iniciar', seed: 5, player: 'norte' })
    send({ type: 'reanudar' })
    clock.tick(8)
    expect(last().state.month).toBe(3)
    expect(last().state.pending?.eventId).toBe('lluvia')
    expect(last().paused).toBe(false)
    expect(clock.intervalMs).toBeNull()

    expect(send(answer).ok).toBe(true)
    clock.tick(2)
    expect(last().state.month).toBe(5)
  })

  it('si estaba en pausa, responder no lo hace correr', () => {
    const { send, clock } = setup(scenario)
    send({ type: 'iniciar', seed: 5, player: 'norte' })
    send({ type: 'avanzar-año' })
    send(answer)
    expect(clock.intervalMs).toBeNull()
  })

  it('avanzar un año se corta en el evento, y no se puede avanzar sin responder', () => {
    const { send, last } = setup(scenario)
    send({ type: 'iniciar', seed: 5, player: 'norte' })
    send({ type: 'avanzar-año' })
    expect(last().state.month).toBe(3)
    expect(send({ type: 'avanzar-mes' })).toMatchObject({ ok: false, error: 'Hay un evento esperando respuesta.' })
    expect(send({ type: 'avanzar-año' })).toMatchObject({ ok: false, error: 'Hay un evento esperando respuesta.' })
    expect(last().state.month).toBe(3)
  })

  it('una respuesta inválida devuelve el motivo y no publica nada', () => {
    const { send, messages } = setup(scenario)
    send({ type: 'iniciar', seed: 5, player: 'norte' })
    const count = messages.length
    expect(send(answer)).toMatchObject({ ok: false, error: 'No hay ningún evento esperando respuesta.' })
    expect(messages).toHaveLength(count)
  })

  it('fija la prioridad de quien juega', () => {
    const { send, last } = setup(scenario)
    send({ type: 'iniciar', seed: 5, player: 'norte' })
    send({ type: 'fijar-prioridad', priority: 'construccion' })
    expect(last().state.factions[0].priority).toBe('construccion')
  })

  it('no inicia con una comunidad que no existe y conserva la partida anterior', () => {
    const { send, last } = setup(scenario)
    send({ type: 'iniciar', seed: 5 })
    send({ type: 'avanzar-mes' })
    expect(send({ type: 'iniciar', seed: 6, player: 'luna' })).toMatchObject({ ok: false, error: 'No existe la comunidad "luna". Hay: norte, sur.' })
    expect(last().state).toMatchObject({ seed: 5, month: 1 })
  })
})
