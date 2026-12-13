import { describe, expect, it } from 'vitest'
import { createRandom } from '../contracts/random.ts'
import type { RunRecord } from './run.ts'
import { groupRuns, typicalOf } from './similarity.ts'

/** Un registro con una sola comunidad que termina con estos valores. */
function record(fe: number, coraje: number, population = 30): RunRecord {
  const factions = [{ id: 'a', population, groups: 3, food: 0, houses: 1, traits: { fe, coraje }, memories: { m: { x: fe, y: 100 - fe } }, bondToOthers: null, leader: null, priority: 'alimento' as const }]
  return { scenarioId: 's', seed: 1, years: 1, summaries: [{ year: 1, factions }], history: [], decisions: [] }
}
const cloud = (fe: number, coraje: number) => [0, 1, 2, 3, 4].map((i) => record(fe + i, coraje - i))

describe('groupRuns', () => {
  it('separa dos nubes', () => {
    expect(groupRuns([...cloud(10, 90), ...cloud(80, 20)])).toEqual({ groups: [[0, 1, 2, 3, 4], [5, 6, 7, 8, 9]], loners: [] })
  })

  it('deja aparte a la que no se parece a ninguna', () => {
    const { groups, loners } = groupRuns([...cloud(10, 10), record(95, 95, 200)])
    expect(groups).toEqual([[0, 1, 2, 3, 4]])
    expect(loners).toEqual([5])
  })

  it('pone primero el grupo más grande', () => {
    expect(groupRuns([...cloud(80, 20).slice(0, 3), ...cloud(10, 90)]).groups.map((group) => group.length)).toEqual([5, 3])
  })

  it('una nube continua se reparte en pocos grupos, no queda toda suelta', () => {
    const random = createRandom(1)
    const { groups, loners } = groupRuns(Array.from({ length: 80 }, () => record(100 * random(), 100 * random(), 20 + 60 * random())))
    expect(groups.length).toBeGreaterThan(1)
    expect(groups.length).toBeLessThanOrEqual(6)
    expect(loners.length).toBeLessThan(10)
  })

  it('si son todas iguales hay un solo grupo', () => {
    expect(groupRuns(Array.from({ length: 6 }, () => record(50, 50)))).toEqual({ groups: [[0, 1, 2, 3, 4, 5]], loners: [] })
  })

  it('no falla con una, con ninguna o con una comunidad vacía', () => {
    expect(groupRuns([record(1, 1)])).toEqual({ groups: [], loners: [0] })
    expect(groupRuns([])).toEqual({ groups: [], loners: [] })
    const empty = record(0, 0, 0)
    empty.summaries[0].factions[0] = { ...empty.summaries[0].factions[0], traits: {}, memories: {} }
    expect(groupRuns([...cloud(10, 90), ...cloud(80, 20), empty]).loners).toEqual([10])
  })
})

describe('typicalOf', () => {
  it('da la corrida más cercana a todas las de su grupo', () => {
    expect(typicalOf(cloud(10, 90), [0, 1, 2, 3, 4])).toBe(2)
  })
})
