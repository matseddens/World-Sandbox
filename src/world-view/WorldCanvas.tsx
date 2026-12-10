import { useEffect, useRef } from 'react'
import type { WorldMap } from '../contracts/map.ts'
import type { VillageSite } from '../contracts/village.ts'
import type { CameraView } from './camera.ts'
import { createWorldScene, type SceneStats, type WorldScene } from './createWorldScene.ts'
import type { ViewStyle } from './style.ts'

export type WorldControls = Pick<WorldScene, 'goToMap' | 'goToVillage' | 'demolishHouse' | 'rebuildVillage'>

interface WorldCanvasProps {
  map: WorldMap
  village: VillageSite
  style: ViewStyle
  onReady?: (controls: WorldControls | null) => void
  onStats?: (stats: SceneStats) => void
}

/**
 * Monta la escena Three.js. Al cambiar de estilo la escena se rearma, pero la
 * cámara conserva su lugar para comparar los estilos desde el mismo punto.
 */
export function WorldCanvas({ map, village, style, onReady, onStats }: WorldCanvasProps) {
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
      style,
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
  }, [map, village, style, onReady])

  return <div ref={containerRef} style={{ position: 'absolute', inset: 0 }} />
}
