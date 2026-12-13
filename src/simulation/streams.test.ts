import { describe, expect, it } from 'vitest'
import { stream } from './streams.ts'

const take = (random: () => number) => Array.from({ length: 5 }, random)

describe('stream', () => {
  it('repite la secuencia con los mismos argumentos', () => {
    expect(take(stream(7, 12, 'a', 'cosecha'))).toEqual(take(stream(7, 12, 'a', 'cosecha')))
  })

  it('cambia con la semilla, el mes, la comunidad o el asunto', () => {
    const base = take(stream(7, 12, 'a', 'cosecha'))
    expect(take(stream(8, 12, 'a', 'cosecha'))).not.toEqual(base)
    expect(take(stream(7, 13, 'a', 'cosecha'))).not.toEqual(base)
    expect(take(stream(7, 12, 'b', 'cosecha'))).not.toEqual(base)
    expect(take(stream(7, 12, 'a', 'evento'))).not.toEqual(base)
  })

  it('reparte parejo el primer valor de cada mes', () => {
    let sum = 0
    for (let month = 1; month <= 2000; month++) sum += stream(1, month, 'a', 'evento')()
    expect(sum / 2000).toBeGreaterThan(0.45)
    expect(sum / 2000).toBeLessThan(0.55)
  })
})
