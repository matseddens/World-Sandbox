import { describe, expect, it } from 'vitest'
import { pointInPolygon, type Point } from '../../contracts/geometry.ts'
import { scatterPoints, type ScatterOptions } from './scatter.ts'

const polygon: Point[] = [
  { x: -5, z: -3 },
  { x: 5, z: -3 },
  { x: 5, z: 3 },
  { x: -5, z: 3 },
]

const base: ScatterOptions = {
  seed: 11,
  polygon,
  center: { x: 0, z: 0 },
  radius: 2,
  count: 10,
  minSpacing: 0.4,
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)

describe('scatterPoints', () => {
  it('da los mismos puntos con la misma semilla', () => {
    expect(scatterPoints(base)).toEqual(scatterPoints(base))
  })

  it('da otros puntos con otra semilla', () => {
    expect(scatterPoints(base)).not.toEqual(scatterPoints({ ...base, seed: 12 }))
  })

  it('consigue la cantidad pedida cuando hay lugar', () => {
    expect(scatterPoints(base)).toHaveLength(10)
  })

  it('deja todos los puntos dentro del polígono y del radio', () => {
    const tight = { ...base, center: { x: 4.5, z: 0 }, radius: 2 }
    for (const point of scatterPoints(tight)) {
      expect(pointInPolygon(point, polygon)).toBe(true)
      expect(distance(point, tight.center)).toBeLessThanOrEqual(tight.radius)
    }
  })

  it('respeta la separación mínima', () => {
    const points = scatterPoints(base)
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        expect(distance(points[i], points[j])).toBeGreaterThanOrEqual(base.minSpacing)
      }
    }
  })

  it('evita las zonas reservadas', () => {
    const avoid = [{ point: { x: 0, z: 0 }, radius: 1 }]
    for (const point of scatterPoints({ ...base, avoid })) {
      expect(distance(point, avoid[0].point)).toBeGreaterThanOrEqual(1)
    }
  })

  it('devuelve menos puntos en vez de romper la separación si no hay lugar', () => {
    const crowded = scatterPoints({ ...base, radius: 0.5, count: 50 })
    expect(crowded.length).toBeLessThan(50)
  })
})
