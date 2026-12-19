import { useCallback, useState } from 'react'
import { aldeasDeMuestra, loadIslaDelMuroScenario, paisajeIslaDelMuro } from '../scenarios/isla-del-muro/index.ts'
import type { SceneStats } from '../world-view/createWorldScene.ts'
import { WorldCanvas, type WorldControls } from '../world-view/WorldCanvas.tsx'
import { EventCard } from './EventCard.tsx'
import { pendingCard } from './readState.ts'
import { TimePanel } from './TimePanel.tsx'
import { useSimulation } from './useSimulation.ts'

const scenario = loadIslaDelMuroScenario()
const map = scenario.map

export function App() {
  const [controls, setControls] = useState<WorldControls | null>(null)
  const [stats, setStats] = useState<SceneStats | null>(null)
  const simulation = useSimulation()
  const card = simulation.snapshot && pendingCard(scenario, simulation.snapshot.state)
  const onReady = useCallback((next: WorldControls | null) => setControls(next), [])

  return (
    <main className="app">
      <WorldCanvas map={map} landscape={paisajeIslaDelMuro} villages={aldeasDeMuestra} onReady={onReady} onStats={setStats} />

      <header className="app__title">World-Sandbox · {map.name}</header>

      <nav className="hud">
        <div className="hud__group">
          <button onClick={() => controls?.goToMap()}>Ver mapa</button>
          <button onClick={() => controls?.goToVillage()}>Ir a la aldea</button>
          <button onClick={() => controls?.toggleHorizon()} title="Bajar o subir la cámara (H)">
            Horizonte
          </button>
        </div>
        <div className="hud__group">
          <button onClick={() => controls?.rotate(-1)} title="Girar a la izquierda (Q)" aria-label="Girar la vista a la izquierda">
            ⟲
          </button>
          <button onClick={() => controls?.rotate(1)} title="Girar a la derecha (E)" aria-label="Girar la vista a la derecha">
            ⟳
          </button>
        </div>
      </nav>

      <TimePanel scenario={scenario} simulation={simulation} />

      {card && (
        <EventCard key={card.key} card={card} onAnswer={(eventId, optionId) => simulation.send({ type: 'responder-evento', eventId, optionId })} />
      )}

      {stats && (
        <aside className="stats" aria-label="Medición">
          <div>PS1 · {stats.resolution}</div>
          <div>{stats.fps.toFixed(0)} fps · CPU {stats.frameMs.toFixed(2)} ms</div>
          <div>{stats.drawCalls} llamadas · {stats.triangles.toLocaleString('es-AR')} triángulos</div>
        </aside>
      )}

      <p className="help">Rueda: acercar o alejar · Arrastrar: mover · Doble clic: enfocar · Q / E: girar · H: horizonte</p>
    </main>
  )
}
