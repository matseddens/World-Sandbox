import { useEffect, useRef } from 'react'
import type { WorldMap } from '../contracts/map.ts'
import type { VillageSite } from '../contracts/village.ts'
import type { CameraView } from './camera.ts'
import { createWorldScene, type SceneStats, type WorldScene } from './createWorldScene.ts'

export type WorldControls = Pick<WorldScene, 'goToMap' | 'goToVillage' | 'rotate'>

interface WorldCanvasProps {
  map: WorldMap
  village: VillageSite
  onReady?: (controls: WorldControls | null) => void
  onStats?: (stats: SceneStats) => void
}

/**
 * Monta la escena Three.js. Si la escena se rearma (por ejemplo, al cambiar
 * de mapa o de aldea), la cámara conserva su lugar.
 */
export function WorldCanvas({ map, village, onReady, onStats }: WorldCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<CameraView | undefined>(undefined)
  const onStatsRef = useRef(onStats)
  useEffect(() => {
    onStatsRef.current = onStats
  }, [onStats])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const scene = createWorldScene(container, map, {
      village,
      initialView: viewRef.current,
      onStats: (stats) => onStatsRef.current?.(stats),
    })
    onReady?.(scene)
    return () => {
      viewRef.current = scene.getView()
      onReady?.(null)
      scene.dispose()
    }
  }, [map, village, onReady])

  return <div ref={containerRef} style={{ position: 'absolute', inset: 0 }} />
}
