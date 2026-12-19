import { describe, expect, it } from 'vitest'
import type { FactionState } from '../contracts/state.ts'
import { evaluate, readDatum } from './conditions.ts'
import { fixtureScenario } from './fixture.ts'
import { createInitialState } from './step.ts'

const scenario = fixtureScenario()
const MONTH = 30

/** Norte, con un poco de historia encima. */
function norte(): FactionState {
  const faction = createInitialState(scenario, 1).factions[0]
  const groups = faction.groups.map((g) => ({
    ...g,
    reserve: g.id === 'loma' ? 25 : 0,
    marks: g.id === 'vado' ? ['deudor'] : [],
    bonds: g.id === 'loma' ? { rio: 33, vado: -7, sur: -40 } : { ...g.bonds },
  }))
  return {
    ...faction, groups, food: 48, hungerMonth: 20, marks: ['reliquia'], lastEvents: { robo: 12 },
    leader: { name: 'Ana', bornMonth: MONTH - 45 * 12 - 5, groupId: 'rio' },
  }
}

const target = { groupId: 'loma', otherId: 'vado' }
const read = (dato: string, faction = norte()) => readDatum(scenario, faction, MONTH, target, dato)

describe('readDatum', () => {
  it.each([
    // El mes 30 de la partida es el séptimo del tercer año, como se ve en pantalla.
    ['mes', 7],
    ['meses-desde-el-inicio', 30],
    ['año', 2],
    ['comunidad.meses-de-comida', 2],
    ['comunidad.poblacion', 24],
    ['comunidad.grupos', 3],
    ['comunidad.viviendas', 5],
    ['comunidad.ocupacion', 0.8],
    ['comunidad.meses-desde-hambre', 10],
    ['comunidad.prioridad', 'alimento'],
    ['comunidad.rasgo.avaricia', 50],
    ['comunidad.recuerdo.puente.sabotaje', 30],
    ['comunidad.vinculo.otras-comunidades', -40 / 3],
    ['comunidad.marca.reliquia', true],
    ['comunidad.marca.otra', false],
    ['comunidad.ocurrio.robo', true],
    ['comunidad.ocurrio.boda', false],
    ['lider.edad', 45],
    ['lider.rasgo.firmeza', 60],
    ['grupo.miembros', 8],
    ['grupo.reserva', 25],
    ['grupo.rasgo.avaricia', 100],
    ['grupo.recuerdo.puente.descuido', 50],
    ['grupo.vinculo.lider', 33],
    ['grupo.vinculo.otro', -7],
    ['grupo.vinculo.otras-comunidades', -40],
    ['grupo.secreto', 'cortaron-la-soga'],
    ['grupo.es-del-lider', false],
    ['otro.marca.deudor', true],
    ['otro.rasgo.avaricia', 50],
    ['otro.vinculo.grupo', 10],
    ['otro.secreto', null],
  ])('%s', (dato, expected) => {
    const value = read(dato)
    if (typeof expected === 'number') expect(value).toBeCloseTo(expected)
    else expect(value).toBe(expected)
  })

  it('sin hambre previa, los meses desde el hambre son muchísimos', () => {
    expect(read('comunidad.meses-desde-hambre', { ...norte(), hungerMonth: null })).toBe(9999)
  })
})

describe('evaluate', () => {
  const check = (condition: Parameters<typeof evaluate>[4], faction = norte()) => evaluate(scenario, faction, MONTH, target, condition)

  it('mayor y menor son estrictos', () => {
    expect(check({ dato: 'comunidad.meses-de-comida', menor: 2 })).toBe(false)
    expect(check({ dato: 'comunidad.meses-de-comida', mayor: 2 })).toBe(false)
    expect(check({ dato: 'comunidad.meses-de-comida', mayor: 1.9, menor: 2.1 })).toBe(true)
  })

  it('secreto es true pregunta si hay alguno', () => {
    expect(check({ dato: 'grupo.secreto', es: true })).toBe(true)
    expect(check({ dato: 'otro.secreto', es: true })).toBe(false)
    expect(check({ dato: 'otro.secreto', es: false })).toBe(true)
    expect(check({ dato: 'grupo.secreto', es: 'cortaron-la-soga' })).toBe(true)
    expect(check({ dato: 'grupo.secreto', es: 'otro' })).toBe(false)
  })

  it('anida todas, alguna y ninguna', () => {
    const yes = { dato: 'meses-desde-el-inicio', mayor: 1 }
    const no = { dato: 'meses-desde-el-inicio', menor: 1 }
    expect(check({ todas: [yes, { alguna: [no, yes] }, { ninguna: [no, no] }] })).toBe(true)
    expect(check({ todas: [yes, no] })).toBe(false)
    expect(check({ alguna: [no, no] })).toBe(false)
    expect(check({ ninguna: [no, yes] })).toBe(false)
  })

  it('sin líder, lo que pregunta por el líder no se cumple', () => {
    expect(check({ dato: 'lider.edad', mayor: 0 }, { ...norte(), leader: null })).toBe(false)
  })
})
