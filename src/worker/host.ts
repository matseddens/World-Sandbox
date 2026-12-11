import { parseRequest, type Command, type CommandResponse, type Snapshot, type Speed, type WorkerMessage } from '../contracts/messages.ts'
import type { Scenario } from '../contracts/scenario.ts'
import type { WorldState } from '../contracts/state.ts'
import { advanceMonths, createInitialState } from '../simulation/step.ts'

/** Reloj: llama a `tick` cada `intervalMs` hasta que se cancela. Las pruebas usan uno manual. */
export interface Ticker {
  start(intervalMs: number, tick: () => void): () => void
}

export interface SimulationHost {
  /** Procesa un pedido recibido y devuelve la respuesta asociada a su ID. */
  handle(input: unknown): CommandResponse
  dispose(): void
}

/**
 * Dueño del estado de partida (BLUEPRINT): recibe comandos, avanza el reloj y
 * publica una instantánea después de cada cambio. No depende del Worker, así
 * corre igual en Node para las pruebas.
 */
export function createSimulationHost(scenario: Scenario, publish: (message: WorkerMessage) => void, ticker: Ticker): SimulationHost {
  let state: WorldState | null = null
  let paused = true
  let speed: Speed = 1
  let stopTicker: (() => void) | null = null

  const snapshot = (): Snapshot | null => (state ? { paused, speed, state } : null)

  function publishSnapshot() {
    const current = snapshot()
    if (current) publish({ type: 'instantanea', snapshot: current })
  }

  function advance(months: number) {
    if (!state) return
    state = advanceMonths(scenario, state, months)
    publishSnapshot()
  }

  function schedule() {
    stopTicker?.()
    stopTicker = null
    if (state && !paused) stopTicker = ticker.start(1000 / speed, () => advance(1))
  }

  function apply(command: Command): string | null {
    if (command.type === 'iniciar') {
      state = createInitialState(scenario, command.seed)
      paused = true
      schedule()
      publishSnapshot()
      return null
    }
    if (!state) return 'No hay partida iniciada.'

    switch (command.type) {
      case 'pausar':
        paused = true
        break
      case 'reanudar':
        paused = false
        break
      case 'velocidad':
        speed = command.monthsPerSecond
        break
      case 'avanzar-mes':
        advance(1)
        return null
      case 'avanzar-año':
        advance(12)
        return null
    }
    schedule()
    publishSnapshot()
    return null
  }

  return {
    handle(input) {
      const parsed = parseRequest(input)
      if (!parsed.ok) return { type: 'respuesta', id: parsed.id, ok: false, error: parsed.error }
      const error = apply(parsed.request.command)
      return error === null
        ? { type: 'respuesta', id: parsed.request.id, ok: true }
        : { type: 'respuesta', id: parsed.request.id, ok: false, error }
    },
    dispose() {
      stopTicker?.()
      stopTicker = null
    },
  }
}
