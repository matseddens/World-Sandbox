import { describe, expect, it } from 'vitest'
import { pointInPolygon } from './geometry.ts'

const square = [
  { x: 0, z: 0 },
  { x: 4, z: 0 },
  { x: 4, z: 4 },
  { x: 0, z: 4 },
]

describe('pointInPolygon', () => {
  it('detecta un punto adentro', () => {
    expect(pointInPolygon({ x: 2, z: 2 }, square)).toBe(true)
  })

  it('detecta un punto afuera', () => {
    expect(pointInPolygon({ x: 5, z: 2 }, square)).toBe(false)
    expect(pointInPolygon({ x: 2, z: -1 }, square)).toBe(false)
  })

  it('funciona con polígonos cóncavos', () => {
    const ele = [
      { x: 0, z: 0 },
      { x: 4, z: 0 },
      { x: 4, z: 1 },
      { x: 1, z: 1 },
      { x: 1, z: 4 },
      { x: 0, z: 4 },
    ]
    expect(pointInPolygon({ x: 0.5, z: 3 }, ele)).toBe(true)
    expect(pointInPolygon({ x: 3, z: 3 }, ele)).toBe(false)
  })
})
