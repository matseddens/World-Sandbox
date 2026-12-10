import { useEffect, useRef } from 'react'
import type { WorldMap } from '../contracts/map.ts'
import { createWorldScene } from './createWorldScene.ts'

/** Monta la escena Three.js del mapa en un contenedor que ocupa todo su padre. */
export function WorldCanvas({ map }: { map: WorldMap }) {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const scene = createWorldScene(container, map)
    return () => scene.dispose()
  }, [map])

  return <div ref={containerRef} style={{ position: 'absolute', inset: 0 }} />
}
