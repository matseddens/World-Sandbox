import { describe, expect, it } from 'vitest'
import { loadScenario, scenarioIds } from './index.ts'

describe('lista de escenarios', () => {
  it('todos los escenarios de la lista son válidos', () => {
    for (const id of scenarioIds) expect(loadScenario(id).id).toBe(id)
  })

  it('nombra los que hay cuando se pide uno que no existe', () => {
    expect(() => loadScenario('atlantida')).toThrow('No existe el escenario "atlantida". Hay: isla-del-muro')
  })
})
