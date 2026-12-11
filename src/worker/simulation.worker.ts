/// <reference lib="webworker" />
import type { WorkerMessage } from '../contracts/messages.ts'
import { loadIslaDelMuroScenario } from '../scenarios/isla-del-muro/index.ts'
import { createSimulationHost } from './host.ts'

// El Worker es dueño del estado de partida (BLUEPRINT). Solo conecta el host
// con los mensajes del navegador y con un reloj de setInterval.
const scope = self as unknown as DedicatedWorkerGlobalScope
const post = (message: WorkerMessage) => scope.postMessage(message)

const host = createSimulationHost(loadIslaDelMuroScenario(), post, {
  start(intervalMs, tick) {
    const handle = setInterval(tick, intervalMs)
    return () => clearInterval(handle)
  },
})

scope.addEventListener('message', (event: MessageEvent<unknown>) => post(host.handle(event.data)))
