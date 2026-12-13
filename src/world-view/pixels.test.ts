import { describe, expect, it } from 'vitest'
import { CHARACTER_FRAME } from './art/catalog.ts'
import { characterPixels, drawingBuffer } from './pixels.ts'

describe('drawingBuffer', () => {
  it('dibuja a la resolución de la pantalla en un monitor común', () => {
    expect(drawingBuffer(1920, 950)).toEqual({ width: 1920, height: 950, scale: 1 })
  })

  it('amplía siempre por un número entero y cubre todo el lienzo', () => {
    for (const [w, h] of [[981, 837], [1536, 731], [2560, 1329], [3840, 2051], [1170, 2532]]) {
      const buffer = drawingBuffer(w, h)
      expect(Number.isInteger(buffer.scale)).toBe(true)
      expect(buffer.width * buffer.scale).toBeGreaterThanOrEqual(w)
      expect(buffer.height * buffer.scale).toBeGreaterThanOrEqual(h)
    }
  })
})

describe('characterPixels', () => {
  it('da siempre un alto entero', () => {
    for (let px = 0; px < 120; px += 0.37) expect(Number.isInteger(characterPixels(px))).toBe(true)
  })

  it('cerca de la escala justa usa el dibujo completo', () => {
    expect(characterPixels(37.4)).toBe(CHARACTER_FRAME.height)
    expect(characterPixels(42.4)).toBe(CHARACTER_FRAME.height)
    expect(characterPixels(78)).toBe(CHARACTER_FRAME.height * 2)
  })

  it('no dibuja personajes de pocos píxeles', () => {
    expect(characterPixels(5)).toBe(0)
  })
})
