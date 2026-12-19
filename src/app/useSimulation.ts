import { useCallback, useEffect, useRef, useState } from 'react'
import type { Command, Snapshot, WorkerMessage } from '../contracts/messages.ts'

/** Semilla de la partida de la demo: fija, así todos ven la misma historia. */
export const DEMO_SEED = 1

export interface Simulation {
  snapshot: Snapshot | null
  /** Último rechazo del Worker, si lo hubo. */
  error: string | null
  send(command: Command): void
  /** Empieza de nuevo: jugando una comunidad, o solo mirando si es null. */
  restart(player: string | null): void
}

/** Arranca la simulación en su Worker y expone la última instantánea. */
export function useSimulation(): Simulation {
  const worker = useRef<Worker | null>(null)
  const nextId = useRef(1)
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [error, setError] = useState<string | null>(null)

  const send = useCallback((command: Command) => {
    worker.current?.postMessage({ id: nextId.current++, command })
  }, [])

  const restart = useCallback(
    (player: string | null) => {
      send({ type: 'iniciar', seed: DEMO_SEED, player })
      send({ type: 'reanudar' })
    },
    [send],
  )

  useEffect(() => {
    const instance = new Worker(new URL('../worker/simulation.worker.ts', import.meta.url), { type: 'module' })
    worker.current = instance
    instance.addEventListener('message', (event: MessageEvent<WorkerMessage>) => {
      const message = event.data
      if (message.type === 'instantanea') setSnapshot(message.snapshot)
      else setError(message.ok ? null : message.error)
    })
    instance.addEventListener('error', () => setError('La simulación se detuvo por un error.'))
    restart(null)
    return () => {
      instance.terminate()
      worker.current = null
    }
  }, [restart])

  return { snapshot, error, send, restart }
}
