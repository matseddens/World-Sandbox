import { describe, expect, it } from 'vitest'

const sources = import.meta.glob<string>('../{simulation,batch,contracts}/**/*.ts', { query: '?raw', import: 'default', eager: true })
const engine = Object.entries(sources).filter(([path]) => !path.endsWith('.test.ts'))

/** Otras funciones de Math pueden dar resultados distintos en otra máquina. */
const ALLOWED_MATH = new Set(['min', 'max', 'abs', 'floor', 'round', 'imul'])

describe('frontera del motor', () => {
  it('encuentra los fuentes del motor', () => {
    expect(engine.length).toBeGreaterThan(5)
  })

  it('no importa nada de los escenarios', () => {
    const leaks = engine.filter(([, code]) => /(from|import)\s*\(?\s*['"][^'"]*scenarios\//.test(code)).map(([path]) => path)
    expect(leaks).toEqual([])
  })

  it('no nombra nada de la isla en la simulación', () => {
    const words = /\b(isla|fe|rencor|codicia|coraje|lealtad|apertura|cataclismo|tribus?|oeste|este muro)\b/i
    const leaks = engine.filter(([path, code]) => path.startsWith('./') && words.test(code)).map(([path]) => path)
    expect(leaks).toEqual([])
  })

  it('usa solo cuentas que dan igual en cualquier máquina', () => {
    const leaks = engine
      .filter(([path]) => path.startsWith('./'))
      .flatMap(([path, code]) => [...code.matchAll(/Math\.(\w+)/g)].filter((m) => !ALLOWED_MATH.has(m[1])).map((m) => `${path}: ${m[0]}`))
    expect(leaks).toEqual([])
  })
})
