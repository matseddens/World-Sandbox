import { useEffect, useRef } from 'react'
import { createWorldScene } from './createWorldScene.ts'

/** Monta la escena Three.js en un contenedor que ocupa todo su padre. */
export function WorldCanvas() {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const scene = createWorldScene(container)
    return () => scene.dispose()
  }, [])

  return <div ref={containerRef} style={{ position: 'absolute', inset: 0 }} />
}
