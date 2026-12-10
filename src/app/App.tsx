import { useCallback, useState } from 'react'
import { aldeaDeMuestra, loadIslaDelMuroMap } from '../scenarios/isla-del-muro/index.ts'
import type { SceneStats } from '../world-view/createWorldScene.ts'
import { VIEW_STYLES, type ViewStyle } from '../world-view/style.ts'
import { WorldCanvas, type WorldControls } from '../world-view/WorldCanvas.tsx'

const map = loadIslaDelMuroMap()

export function App() {
  const [style, setStyle] = useState<ViewStyle>('ps1')
  const [controls, setControls] = useState<WorldControls | null>(null)
  const [stats, setStats] = useState<SceneStats | null>(null)
  const onReady = useCallback((next: WorldControls | null) => setControls(next), [])

  return (
    <main className="app">
      <WorldCanvas map={map} village={aldeaDeMuestra} style={style} onReady={onReady} onStats={setStats} />

      <header className="app__title">World-Sandbox · {map.name}</header>

      <nav className="hud">
        <div className="hud__group" role="radiogroup" aria-label="Estilo">
          {VIEW_STYLES.map((option) => (
            <button
              key={option.id}
              role="radio"
              aria-checked={style === option.id}
              className={style === option.id ? 'is-active' : ''}
              onClick={() => setStyle(option.id)}
            >
              {option.label}
            </button>
          ))}
        </div>
        <div className="hud__group">
          <button onClick={() => controls?.goToMap()}>Ver mapa</button>
          <button onClick={() => controls?.goToVillage()}>Ir a la aldea</button>
        </div>
        {style === 'voxel' && (
          <div className="hud__group">
            <button onClick={() => controls?.demolishHouse()}>Derribar una casa</button>
            <button onClick={() => controls?.rebuildVillage()}>Reconstruir</button>
          </div>
        )}
      </nav>

      {stats && (
        <aside className="stats" aria-label="Medición">
          <div>{stats.style === 'ps1' ? 'PS1' : 'Voxel'} · {stats.resolution}</div>
          <div>{stats.fps.toFixed(0)} fps · CPU {stats.frameMs.toFixed(2)} ms</div>
          <div>{stats.drawCalls} llamadas · {stats.triangles.toLocaleString('es-AR')} triángulos</div>
          {stats.voxels > 0 && <div>{stats.voxels.toLocaleString('es-AR')} vóxeles</div>}
        </aside>
      )}

      <p className="help">Rueda: acercar o alejar · Arrastrar: mover · Doble clic: enfocar</p>
    </main>
  )
}
