import { describe, expect, it } from 'vitest'
import type { Scenario } from '../contracts/scenario.ts'
import type { ScriptedAnswer, WorldState } from '../contracts/state.ts'
import { stepEconomy } from './economy.ts'
import { chooseOption, resolveEvent } from './events.ts'
import { depositEvents, fixtureScenario } from './fixture.ts'
import { advanceMonths, createInitialState, stepMonth } from './step.ts'

const TWO = [
  { id: 'si', texto: 'Sí.', relato: '{comunidad} dice que sí.', efectos: [{ rasgo: 'firmeza', de: 'comunidad', cambia: 3 }] },
  { id: 'no', texto: 'No.', relato: '{comunidad} dice que no.', efectos: [{ rasgo: 'firmeza', de: 'comunidad', cambia: -3 }] },
]
const event = (id: string, extra: Record<string, unknown> = {}) => ({ id, toca: 'comunidad', peso: 1, pausa: 0, texto: 'Pasa algo.', opciones: TWO, ...extra })

/** La muestra con estos eventos y todos los meses con sorteo. */
const withEvents = (eventos: unknown[], sorteo = { comun: 1, raro: 0 }): Scenario => fixtureScenario((raw) => Object.assign(raw, { eventos, sorteo }))
const happened = (state: WorldState, id: string, factionId?: string) =>
  state.history.filter((e) => e.kind === 'evento' && e.eventId === id && (!factionId || e.factionId === factionId))

describe('sorteo', () => {
  it('como mucho pasa un evento por comunidad y por mes', () => {
    const scenario = withEvents([event('a'), event('b')])
    const state = advanceMonths(scenario, createInitialState(scenario, 1), 24)
    expect(state.history.filter((e) => e.kind === 'evento')).toHaveLength(48)
    expect(happened(state, 'a').length).toBeGreaterThan(5)
    expect(happened(state, 'b').length).toBeGreaterThan(5)
  })

  it('respeta la pausa en cada comunidad', () => {
    const scenario = withEvents([event('a', { pausa: 6 })])
    const state = advanceMonths(scenario, createInitialState(scenario, 1), 24)
    expect(happened(state, 'a', 'norte').map((e) => e.month)).toEqual([1, 7, 13, 19])
    expect(happened(state, 'a', 'sur').map((e) => e.month)).toEqual([1, 7, 13, 19])
  })

  it('unaVez vale para toda la corrida', () => {
    const scenario = withEvents([event('a', { unaVez: true })])
    expect(happened(advanceMonths(scenario, createInitialState(scenario, 1), 24), 'a')).toHaveLength(1)
  })

  it('con peso 0 nunca sale sorteado', () => {
    const scenario = withEvents([event('a', { peso: 0 })])
    expect(happened(advanceMonths(scenario, createInitialState(scenario, 1), 24), 'a')).toEqual([])
  })

  it('los raros tienen su propio mazo', () => {
    const eventos = [event('comun'), event('rareza', { raro: true })]
    const never = withEvents(eventos)
    expect(happened(advanceMonths(never, createInitialState(never, 1), 24), 'rareza')).toEqual([])
    const always = withEvents(eventos, { comun: 1, raro: 1 })
    expect(happened(advanceMonths(always, createInitialState(always, 1), 24), 'comun')).toEqual([])
  })

  it('pesoPor inclina el sorteo según el carácter', () => {
    const scenario = withEvents([event('a', { pesoPor: { rasgo: 'firmeza', en0: 0, en100: 0 } }), event('b')])
    expect(happened(advanceMonths(scenario, createInitialState(scenario, 1), 24), 'a')).toEqual([])
  })

  it('le toca a un grupo que cumple la condición', () => {
    const scenario = withEvents([event('a', { toca: 'grupo', cuando: { dato: 'grupo.secreto', es: true }, texto: '{grupo}' })])
    const state = advanceMonths(scenario, createInitialState(scenario, 1), 6)
    expect(happened(state, 'a').map((e) => e.groupId)).toEqual(Array(6).fill('loma'))
  })

  it('un par son dos grupos distintos', () => {
    const scenario = withEvents([event('a', { toca: 'par', opciones: [{ id: 'x', texto: 'x', relato: '{grupo}/{otro}', efectos: [] }] })])
    const state = advanceMonths(scenario, createInitialState(scenario, 1), 60)
    for (const entry of happened(state, 'a')) {
      const [a, b] = entry.text.split('/')
      expect(a).not.toBe(b)
    }
  })
})

describe('eventos programados', () => {
  const chain = (next: Record<string, unknown> = {}, effects: unknown[] = []) =>
    withEvents([
      event('a', { toca: 'grupo', unaVez: true, opciones: [{ id: 'x', texto: 'x', relato: 'x', efectos: [{ programar: 'b', 'en-meses': [3, 3] }, ...effects] }] }),
      event('b', { toca: 'grupo', peso: 0, opciones: [{ id: 'x', texto: 'x', relato: 'Vuelve {grupo}.', efectos: [] }], ...next }),
    ])

  it('ocurre en su mes y con el mismo destinatario', () => {
    const scenario = chain()
    const state = advanceMonths(scenario, createInitialState(scenario, 1), 12)
    expect(happened(state, 'b').map((e) => [e.month, e.groupId])).toEqual([[4, happened(state, 'a')[0].groupId]])
  })

  it('si el grupo ya no está, se omite y queda anotado', () => {
    const scenario = chain({}, [{ irse: 'grupo' }])
    const state = advanceMonths(scenario, createInitialState(scenario, 1), 12)
    expect(happened(state, 'b')).toEqual([])
    expect(state.history.filter((e) => e.kind === 'omitido').map((e) => [e.month, e.eventId])).toEqual([[4, 'b']])
    expect(state.factions.every((f) => f.scheduled.length === 0)).toBe(true)
  })

  it('si no cumple la condición, se omite y ese mes sigue el sorteo', () => {
    const scenario = fixtureScenario((raw) => {
      const base = chain({ cuando: { dato: 'meses-desde-el-inicio', mayor: 100 } })
      Object.assign(raw, { sorteo: { comun: 1, raro: 0 }, eventos: [...base.eventos, event('c', { cuando: { dato: 'meses-desde-el-inicio', mayor: 3 } })] })
    })
    const state = advanceMonths(scenario, createInitialState(scenario, 1), 4)
    const omitted = state.history.find((e) => e.kind === 'omitido')!
    expect(omitted.month).toBe(4)
    expect(happened(state, 'c', omitted.factionId)).toHaveLength(1)
  })

  it('si vencen dos juntos, el segundo pasa al mes siguiente', () => {
    const scenario = chain({}, [{ programar: 'b', 'en-meses': [3, 3] }])
    expect(happened(advanceMonths(scenario, createInitialState(scenario, 1), 12), 'b').map((e) => e.month)).toEqual([4, 5])
  })
})

describe('decisiones', () => {
  const scenario = fixtureScenario((raw) => Object.assign(raw, { eventos: depositEvents(), politica: { ...raw.politica, azar: 0 } }))
  const deposit = scenario.eventos[0]
  const withFirmness = (firmeza: number) => {
    const faction = createInitialState(scenario, 1).factions[0]
    return { ...faction, groups: faction.groups.map((g) => ({ ...g, traits: { avaricia: 50, firmeza } })) }
  }

  it('la política decide según el carácter', () => {
    expect(chooseOption(scenario, withFirmness(90), deposit, 5, 1)).toEqual({ optionId: 'echarlos', by: 'politica' })
    expect(chooseOption(scenario, withFirmness(10), deposit, 5, 1)).toEqual({ optionId: 'perdonar', by: 'politica' })
  })

  it('una respuesta guionada gana', () => {
    const answer = { factionId: 'norte', eventId: 'deposito-descubierto', optionId: 'perdonar' }
    expect(chooseOption(scenario, withFirmness(90), deposit, 5, 1, [answer])).toEqual({ optionId: 'perdonar', by: 'guion' })
    expect(chooseOption(scenario, withFirmness(90), deposit, 5, 1, [{ ...answer, month: 6 }]).by).toBe('politica')
    expect(chooseOption(scenario, withFirmness(90), deposit, 5, 1, [{ ...answer, factionId: 'sur' }]).by).toBe('politica')
  })

  it('una respuesta guionada que no existe se avisa', () => {
    expect(() => chooseOption(scenario, withFirmness(90), deposit, 5, 1, [{ factionId: 'norte', eventId: deposit.id, optionId: 'huir' }])).toThrow(
      'El evento "deposito-descubierto" no tiene la opción "huir". Hay: perdonar, echarlos.',
    )
  })

  it('resolver deja el relato en el historial y la decisión anotada', () => {
    const state = { ...createInitialState(scenario, 1), month: 9 }
    const after = resolveEvent(scenario, state, { factionId: 'norte', eventId: deposit.id, target: { groupId: 'loma' } }, 'echarlos', 'politica')
    expect(after.history.at(-1)).toMatchObject({ month: 9, kind: 'evento', text: 'Norte echa a Loma.', eventId: deposit.id, optionId: 'echarlos', groupId: 'loma' })
    expect(after.decisions).toEqual([{ month: 9, factionId: 'norte', by: 'politica', kind: 'evento', eventId: deposit.id, optionId: 'echarlos' }])
    expect(after.factions[0].groups.map((g) => g.id)).toEqual(['rio', 'vado'])
    expect(after.factions[1]).toBe(state.factions[1])
  })

  it('un evento de una sola opción pasa sin que nadie decida', () => {
    const solo = withEvents([event('a', { opciones: [TWO[0]] })])
    const state = advanceMonths(solo, createInitialState(solo, 1, 'norte'), 3)
    expect(state.month).toBe(3)
    expect(happened(state, 'a', 'norte')).toHaveLength(3)
    expect(state.decisions).toEqual([])
  })
})

describe('mundos paralelos', () => {
  it('cambiar una sola respuesta cambia el carácter y no el clima', () => {
    const scenario = withEvents([event('a', { pausa: 24 })], { comun: 0.3, raro: 0 })
    const first = createInitialState(scenario, 5)
    const base = advanceMonths(scenario, first, 600)
    const change = base.decisions.find((d) => d.kind === 'evento' && d.factionId === 'norte')!
    const script: ScriptedAnswer[] = [{ factionId: 'norte', eventId: 'a', month: change.month, optionId: change.optionId === 'si' ? 'no' : 'si' }]

    let a = first
    let b = first
    for (let month = 1; month <= 600; month++) {
      const harvest = (state: WorldState) => state.factions.map((f) => stepEconomy(scenario, f, month, state.seed).harvest)
      expect(harvest(b)).toEqual(harvest(a))
      a = stepMonth(scenario, a).state
      b = stepMonth(scenario, b, script).state
    }
    expect(a).toEqual(base)
    expect(b.factions[0].groups.map((g) => g.traits)).not.toEqual(a.factions[0].groups.map((g) => g.traits))
  })
})

describe('el jugador', () => {
  const scenario = withEvents([event('a', { pausa: 5, cuando: { dato: 'meses-desde-el-inicio', mayor: 2 } })])

  it('su evento espera respuesta y las demás comunidades ya resolvieron el mes', () => {
    const state = advanceMonths(scenario, createInitialState(scenario, 1, 'norte'), 12)
    expect(state.month).toBe(3)
    expect(state.pending).toEqual({ factionId: 'norte', eventId: 'a', target: {} })
    expect(happened(state, 'a', 'sur')).toHaveLength(1)
    expect(happened(state, 'a', 'norte')).toEqual([])
    expect(() => stepMonth(scenario, state)).toThrow('Hay un evento esperando respuesta.')
  })

  it('la política no toca la prioridad del jugador', () => {
    const quiet = fixtureScenario()
    const state = advanceMonths(quiet, createInitialState(quiet, 1, 'norte'), 240)
    expect(state.decisions.some((d) => d.factionId === 'norte')).toBe(false)
    expect(state.decisions.some((d) => d.factionId === 'sur')).toBe(true)
  })

  it('el resumen del año espera a la respuesta', () => {
    const yearly = withEvents([event('a', { pausa: 50, cuando: { dato: 'meses-desde-el-inicio', mayor: 11 } })])
    const waiting = advanceMonths(yearly, createInitialState(yearly, 1, 'norte'), 12)
    expect(waiting.yearSummaries).toEqual([])
    const after = resolveEvent(yearly, waiting, waiting.pending!, 'si', 'jugador')
    expect(after.pending).toBeNull()
    expect(after.yearSummaries).toHaveLength(1)
    expect(after.yearSummaries[0].factions[0].traits.firmeza).toBeCloseTo(after.factions[0].groups.reduce((t, g) => t + g.members * g.traits.firmeza, 0) / after.factions[0].groups.reduce((t, g) => t + g.members, 0))
  })

  it('no se puede jugar una comunidad que no existe', () => {
    expect(() => createInitialState(scenario, 1, 'luna')).toThrow('No existe la comunidad "luna". Hay: norte, sur.')
  })
})
