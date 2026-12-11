import { describe, expect, it } from 'vitest'
import type { Command, Snapshot, WorkerMessage } from '../contracts/messages.ts'
import { loadIslaDelMuroScenario } from '../scenarios/isla-del-muro/index.ts'
import { createSimulationHost, type Ticker } from './host.ts'

const scenario = loadIslaDelMuroScenario()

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

function setup() {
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
