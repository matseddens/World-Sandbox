import { describe, expect, it } from 'vitest'
import { fixtureScenario } from './fixture.ts'
import { leverValue } from './levers.ts'

const traits = (avaricia: number) => ({ avaricia, firmeza: 50 })

describe('leverValue', () => {
  it('interpola en línea recta entre los extremos de la conexión', () => {
    const scenario = fixtureScenario()
    expect(leverValue(scenario, 'desvio', traits(0))).toBeCloseTo(0)
    expect(leverValue(scenario, 'desvio', traits(50))).toBeCloseTo(0.15)
    expect(leverValue(scenario, 'desvio', traits(100))).toBeCloseTo(0.3)
  })

  it('suma las conexiones a la misma palanca', () => {
    const scenario = fixtureScenario((raw) => raw.conexiones.push({ rasgo: 'firmeza', palanca: 'desvio', en0: 0, en100: 0.2 }))
    expect(leverValue(scenario, 'desvio', traits(100))).toBeCloseTo(0.4)
  })

  it('recorta a los límites de la palanca', () => {
    const scenario = fixtureScenario((raw) => raw.conexiones.push({ rasgo: 'avaricia', palanca: 'desvio', en0: 0, en100: 0.6 }))
    expect(leverValue(scenario, 'desvio', traits(100))).toBe(0.5)
  })

  it('sin conexiones da la base', () => {
    const scenario = fixtureScenario()
    expect(leverValue(scenario, 'trabajo', traits(50))).toBe(1)
    expect(leverValue(scenario, 'division', traits(50))).toBe(14)
  })
})
