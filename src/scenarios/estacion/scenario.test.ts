import { describe, expect, it } from 'vitest'
import { renderReport } from '../../batch/report.ts'
import { runOne } from '../../batch/run.ts'
import { loadScenario } from '../index.ts'
import { loadEstacionScenario } from './index.ts'

// La estación existe para probar que el motor no sabe nada de la isla.
const scenario = loadEstacionScenario()
const records = Array.from({ length: 20 }, (_, i) => runOne(scenario, i + 1, scenario.duracion))

describe('la estación', () => {
  it('está en la lista y es otra cosa: una sola comunidad, cuatro cuadrillas de seis', () => {
    expect(loadScenario('estacion').id).toBe('estacion')
    expect(scenario.duracion).toBe(20)
    expect(scenario.factions).toHaveLength(1)
    expect(scenario.factions[0].grupos.map((group) => group.miembros)).toEqual([6, 6, 6, 6])
    expect(scenario.rasgos.map((trait) => trait.id)).toEqual(['disciplina', 'nostalgia', 'confianza'])
    expect(scenario.recuerdos[0].interpretaciones.map((part) => part.id)).toEqual(['olvido', 'accidente', 'algo-paso'])
    expect(scenario.map.walls).toEqual([])
    expect(scenario.eventos.filter((event) => !event.raro)).toHaveLength(4)
    expect(scenario.eventos.filter((event) => event.raro)).toHaveLength(1)
  })

  it('20 corridas llegan al final, y en casi todas queda gente', () => {
    for (const { summaries } of records) expect(summaries).toHaveLength(20)
    expect(records.filter(({ summaries }) => summaries[19].factions[0].population > 0).length).toBeGreaterThanOrEqual(15)
  })

  it('cada evento común pasa en alguna corrida', () => {
    const seen = new Set(records.flatMap((record) => record.history.map((entry) => entry.eventId)))
    expect(scenario.eventos.filter((event) => !event.raro && !seen.has(event.id))).toEqual([])
  })

  it('el informe habla de cuadrillas, aire y módulos, y de nada de la isla', () => {
    const visible = renderReport(scenario, records)
      .replace(/<(style|script)>[\s\S]*?<\/\1>/g, '')
      .replace(/<[^>]*>/g, ' ')
      // El título de la sección es del informe, no del escenario.
      .replaceAll('Familias de historias', '')
    for (const word of [/cuadrillas/i, /\baire\b/i, /módulos/i]) expect(visible).toMatch(word)
    expect(visible).not.toMatch(/familia|\bcasas?\b|alimento|tribu|montaña/i)
    expect(visible).not.toMatch(/NaN|undefined|[{}]/)
  })
})
