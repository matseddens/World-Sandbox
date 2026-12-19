import { describe, expect, it } from 'vitest'
import { depositEvents, fixtureScenario } from '../simulation/fixture.ts'
import { outputNames, parseScript, runOne } from './run.ts'

const scenario = fixtureScenario((raw) => Object.assign(raw, { eventos: depositEvents() }))

describe('runOne', () => {
  it('repetir una semilla da un registro idéntico, también después de pasar por JSON', () => {
    const record = runOne(scenario, 7, 20)
    expect(runOne(scenario, 7, 20)).toEqual(record)
    expect(JSON.parse(JSON.stringify(record))).toEqual(record)
  })

  it('guarda un resumen por año con quién conduce y qué priorizan', () => {
    const { seed, years, scenarioId, summaries } = runOne(scenario, 7, 20)
    expect({ seed, years, scenarioId }).toEqual({ seed: 7, years: 20, scenarioId: 'puente' })
    expect(summaries.map((summary) => summary.year)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1))
    expect(summaries[0].factions[0]).toMatchObject({ leader: expect.stringMatching(/Ana|Beto|Ciro/), priority: expect.stringMatching(/alimento|construccion/) })
  })

  it('una corrida con una comunidad vacía llega al final', () => {
    const doomed = fixtureScenario((raw) => {
      raw.factions[0].start.food = 0
      raw.rules.harvest = raw.rules.harvest.map(() => 0)
      raw.rules.starvation = 1
    })
    const { summaries } = runOne(doomed, 1, 30)
    expect(summaries).toHaveLength(30)
    expect(summaries[29].factions[0]).toMatchObject({ population: 0, leader: null })
  })
})

describe('parseScript', () => {
  const answer = { factionId: 'norte', eventId: 'deposito-descubierto', optionId: 'perdonar' }

  it('acepta una lista de respuestas, con mes o sin mes', () => {
    expect(parseScript(scenario, [answer, { ...answer, month: 12 }])).toEqual([answer, { ...answer, month: 12 }])
  })

  it('dice qué respuesta está mal', () => {
    expect(() => parseScript(scenario, {})).toThrow('Las respuestas tienen que ser una lista.')
    expect(() => parseScript(scenario, [answer, { factionId: 'norte' }])).toThrow('Respuesta 2: falta o sobra algo. Lleva factionId, eventId, optionId y, si hace falta, month.')
    expect(() => parseScript(scenario, [{ ...answer, factionId: 'luna' }])).toThrow('Respuesta 1: no existe la comunidad "luna".')
    expect(() => parseScript(scenario, [{ ...answer, eventId: 'nada' }])).toThrow('Respuesta 1: no existe el evento "nada".')
    expect(() => parseScript(scenario, [{ ...answer, optionId: 'huir' }])).toThrow('Respuesta 1: "deposito-descubierto" no tiene la opción "huir".')
  })
})

describe('outputNames', () => {
  it('cien corridas van a la carpeta del escenario', () => {
    expect(outputNames('puente', { count: 100, first: 1, scripted: false })).toEqual({ folder: 'puente', report: 'informe.html' })
  })

  it('un mundo con respuestas fijas no pisa el original ni el informe de las cien', () => {
    expect(outputNames('puente', { count: 1, first: 7, scripted: true })).toEqual({ folder: 'puente-con-respuestas', report: 'informe-semilla-7.html' })
    expect(outputNames('puente', { count: 1, first: 7, scripted: false })).toEqual({ folder: 'puente', report: 'informe-semilla-7.html' })
  })
})
