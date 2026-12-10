import { loadIslaDelMuroMap } from '../scenarios/isla-del-muro/index.ts'
import { WorldCanvas } from '../world-view/WorldCanvas.tsx'

const map = loadIslaDelMuroMap()

export function App() {
  return (
    <main className="app">
      <WorldCanvas map={map} />
      <header className="app__title">World-Sandbox · {map.name}</header>
    </main>
  )
}
