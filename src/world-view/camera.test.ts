import { describe, expect, it } from 'vitest'
import { approachView, cameraPose, clampZoom, LOCAL_RIG, STRATEGIC_RIG, type CameraView } from './camera.ts'

const focus = { x: 3, z: -2 }
const pitch = (zoom: number) => {
  const { position, target } = cameraPose({ focus, zoom }, 0)
  return Math.atan2(position.y - target.y, position.z - target.z)
}

describe('cameraPose', () => {
  it('en zoom 0 muestra el mapa desde arriba', () => {
    const { position } = cameraPose({ focus, zoom: 0 }, 0)
    expect(position.y).toBeCloseTo(STRATEGIC_RIG.height)
  })

  it('en zoom 1 baja a la escena local sobre el suelo', () => {
    const { position } = cameraPose({ focus, zoom: 1 }, 0.4)
    expect(position.y).toBeCloseTo(0.4 + LOCAL_RIG.height)
  })

  it('mira siempre al punto enfocado', () => {
    for (const zoom of [0, 0.3, 0.7, 1]) {
      const { target } = cameraPose({ focus, zoom }, 0.4)
      expect(target.x).toBeCloseTo(focus.x)
      expect(target.z).toBeCloseTo(focus.z)
    }
  })

  it('baja y se inclina de forma continua al acercarse', () => {
    let lastHeight = Infinity
    let lastPitch = Infinity
    for (let zoom = 0; zoom <= 1.0001; zoom += 0.1) {
      const { position } = cameraPose({ focus, zoom }, 0)
      expect(position.y).toBeLessThan(lastHeight)
      expect(pitch(zoom)).toBeLessThan(lastPitch)
      lastHeight = position.y
      lastPitch = pitch(zoom)
    }
  })
})

describe('clampZoom', () => {
  it('limita el zoom a [0, 1]', () => {
    expect(clampZoom(-0.2)).toBe(0)
    expect(clampZoom(1.5)).toBe(1)
    expect(clampZoom(0.4)).toBe(0.4)
  })
})

describe('approachView', () => {
  it('se acerca al objetivo sin pasarse y converge', () => {
    let view: CameraView = { focus: { x: 0, z: 0 }, zoom: 0 }
    const target: CameraView = { focus: { x: 4, z: 2 }, zoom: 1 }
    for (let i = 0; i < 200; i++) {
      const next = approachView(view, target, 1 / 60)
      expect(next.zoom).toBeGreaterThanOrEqual(view.zoom)
      expect(next.zoom).toBeLessThanOrEqual(1)
      view = next
    }
    expect(view.zoom).toBeCloseTo(1, 3)
    expect(view.focus.x).toBeCloseTo(4, 3)
  })
})
