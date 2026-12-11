import { describe, expect, it } from 'vitest'
import { createRandom, deriveSeed, nextRandom } from './random.ts'

function take(seed: number, n: number): number[] {
  const random = createRandom(seed)
  return Array.from({ length: n }, () => random())
}

describe('createRandom', () => {
  it('repite la misma secuencia con la misma semilla', () => {
    expect(take(42, 20)).toEqual(take(42, 20))
  })

  it('da secuencias distintas con semillas distintas', () => {
    expect(take(42, 20)).not.toEqual(take(43, 20))
  })

  it('devuelve valores en [0, 1)', () => {
    for (const value of take(7, 1000)) {
      expect(value).toBeGreaterThanOrEqual(0)
      expect(value).toBeLessThan(1)
    }
  })
})

describe('nextRandom', () => {
  it('da la misma secuencia que createRandom, con el estado a la vista', () => {
    let state = 42
    const values = Array.from({ length: 20 }, () => {
      const step = nextRandom(state)
      state = step.state
      return step.value
    })
    expect(values).toEqual(take(42, 20))
  })
})

describe('deriveSeed', () => {
  it('es estable para la misma semilla y clave', () => {
    expect(deriveSeed(1, 'oeste')).toBe(deriveSeed(1, 'oeste'))
  })

  it('cambia con la clave y con la semilla', () => {
    expect(deriveSeed(1, 'oeste')).not.toBe(deriveSeed(1, 'este'))
    expect(deriveSeed(1, 'oeste')).not.toBe(deriveSeed(2, 'oeste'))
  })
})
