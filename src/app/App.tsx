import { useCallback, useState } from 'react'
import { aldeaDeMuestra, loadIslaDelMuroMap } from '../scenarios/isla-del-muro/index.ts'
import type { SceneStats } from '../world-view/createWorldScene.ts'
import { WorldCanvas, type WorldControls } from '../world-view/WorldCanvas.tsx'

const map = loadIslaDelMuroMap()

export function App() {
  const [controls, setControls] = useState<WorldControls | null>(null)
  const [stats, setStats] = useState<SceneStats | null>(null)
  const onReady = useCallback((next: WorldControls | null) => setControls(next), [])

  return (
    <main className="app">
      <WorldCanvas map={map} village={aldeaDeMuestra} onReady={onReady} onStats={setStats} />

      <header className="app__title">World-Sandbox · {map.name}</header>

      <nav className="hud">
        <div className="hud__group">
          <button onClick={() => controls?.goToMap()}>Ver mapa</button>
          <button onClick={() => controls?.goToVillage()}>Ir a la aldea</button>
        </div>
      </nav>

      {stats && (
        <aside className="stats" aria-label="Medición">
          <div>PS1 · {stats.resolution}</div>
          <div>{stats.fps.toFixed(0)} fps · CPU {stats.frameMs.toFixed(2)} ms</div>
          <div>{stats.drawCalls} llamadas · {stats.triangles.toLocaleString('es-AR')} triángulos</div>
        </aside>
      )}

      <p className="help">Rueda: acercar o alejar · Arrastrar: mover · Doble clic: enfocar</p>
    </main>
  )
}
