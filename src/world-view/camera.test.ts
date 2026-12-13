import { describe, expect, it } from 'vitest'
import { CHARACTER_FRAME, CHARACTER_WORLD_HEIGHT } from './art/catalog.ts'
import {
  approachView,
  cameraPose,
  clampZoom,
  LOCAL_RIG,
  projectedPixels,
  QUARTER_TURN,
  screenDirection,
  STRATEGIC_RIG,
  type CameraView,
} from './camera.ts'
import { PS1_LINES } from './ps1.ts'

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

describe('escala de los sprites', () => {
  it('en zoom 1 un personaje en el foco ocupa tantas líneas como píxeles tiene su cuadro', () => {
    const { position, target } = cameraPose({ focus, zoom: 1 }, 0)
    const distance = Math.hypot(position.x - target.x, position.y - target.y, position.z - target.z)
    expect(projectedPixels(CHARACTER_WORLD_HEIGHT, distance, PS1_LINES)).toBeCloseTo(CHARACTER_FRAME.height, 1)
  })

  it('en zoom 1 la cámara mira con unos 30° de inclinación, como una vista táctica', () => {
    expect((pitch(1) * 180) / Math.PI).toBeCloseTo(30, 0)
  })

  it('lejos, el mismo personaje se ve más chico', () => {
    expect(projectedPixels(CHARACTER_WORLD_HEIGHT, 5, PS1_LINES)).toBeLessThan(CHARACTER_FRAME.height)
  })

  it('el mapa estratégico sigue entrando entero', () => {
    // La isla mide 20 de ancho; en zoom 0 tiene que caber con margen a lo ancho de una pantalla 4:3.
    const { position, target } = cameraPose({ focus, zoom: 0 }, 0, 4 / 3)
    const distance = Math.hypot(position.x - target.x, position.y - target.y, position.z - target.z)
    const visibleHeight = PS1_LINES / projectedPixels(1, distance, PS1_LINES)
    expect(visibleHeight * (4 / 3)).toBeGreaterThan(24)
  })
})

describe('giro de la cámara', () => {
  const focus = { x: 2, z: -1 }

  it('sin giro, la cámara queda al sur del foco', () => {
    const { position } = cameraPose({ focus, zoom: 1, heading: 0 }, 0)
    expect(position.x).toBeCloseTo(focus.x)
    expect(position.z).toBeGreaterThan(focus.z)
  })

  it('con un cuarto de vuelta, la cámara pasa al este y conserva la distancia', () => {
    const south = cameraPose({ focus, zoom: 1, heading: 0 }, 0).position
    const east = cameraPose({ focus, zoom: 1, heading: QUARTER_TURN }, 0).position
    expect(east.z).toBeCloseTo(focus.z)
    expect(east.x).toBeGreaterThan(focus.x)
    expect(east.x - focus.x).toBeCloseTo(south.z - focus.z)
    expect(east.y).toBeCloseTo(south.y)
  })

  it('el giro se acerca con suavizado y llega al objetivo', () => {
    let view: CameraView = { focus, zoom: 1, heading: 0 }
    const target = { focus, zoom: 1, heading: QUARTER_TURN }
    view = approachView(view, target, 0.05)
    expect(view.heading).toBeGreaterThan(0)
    expect(view.heading).toBeLessThan(QUARTER_TURN)
    for (let i = 0; i < 200; i++) view = approachView(view, target, 0.05)
    expect(view.heading).toBeCloseTo(QUARTER_TURN)
  })

  it('traduce un movimiento del mundo a lo que ve la cámara', () => {
    // Sin giro: el este es la derecha y el sur viene hacia la cámara.
    expect(screenDirection(0, { x: 1, z: 0 })).toEqual({ right: true, towardCamera: false })
    expect(screenDirection(0, { x: 0, z: 1 })).toEqual({ right: false, towardCamera: true })
    // Con la cámara al este, ir al este es venir hacia la cámara y el norte queda a la derecha.
    expect(screenDirection(QUARTER_TURN, { x: 1, z: 0 }).towardCamera).toBe(true)
    expect(screenDirection(QUARTER_TURN, { x: 0, z: -1 }).right).toBe(true)
  })
})

describe('cámara baja', () => {
  const look = (zoom: number, tilt: number) => cameraPose({ focus, zoom, tilt }, 0.3)

  it('de cerca baja hasta que el horizonte entra en el cuadro', () => {
    const { position, target, fov } = look(1, 1)
    const down = Math.atan2(position.y - target.y, position.z - target.z)
    expect(down).toBeLessThan((fov * Math.PI) / 360)
    expect(position.y).toBeGreaterThan(0.3)
  })

  it('en el mapa no cambia nada', () => {
    expect(look(0, 1)).toEqual(look(0, 0))
  })
})
