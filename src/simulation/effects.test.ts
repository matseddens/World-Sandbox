import { describe, expect, it } from 'vitest'
import type { Effect } from '../contracts/events.ts'
import type { FactionState, GroupState } from '../contracts/state.ts'
import { applyEffects } from './effects.ts'
import { fixtureScenario } from './fixture.ts'
import { populationOf } from './measure.ts'
import { createInitialState } from './step.ts'

const scenario = fixtureScenario()
const MONTH = 30
const target = { groupId: 'loma', otherId: 'vado' }
const start = (): FactionState => createInitialState(scenario, 1).factions[0]
const run = (effects: Effect[], faction = start(), seed = 1) => applyEffects(scenario, faction, target, effects, MONTH, seed)
const group = (faction: FactionState, id: string): GroupState => faction.groups.find((g) => g.id === id)!
const only = (id: string, change: Partial<GroupState>, faction = start()) => ({ ...faction, groups: faction.groups.map((g) => (g.id === id ? { ...g, ...change } : g)) })

describe('applyEffects', () => {
  it('mueve un rasgo a quien se le dice, lo recorta y anota el mes', () => {
    const { faction } = run([{ rasgo: 'avaricia', de: 'grupo', cambia: 30 }, { rasgo: 'avaricia', de: 'otro', cambia: -5 }, { rasgo: 'firmeza', de: 'lider', cambia: 7 }])
    expect(group(faction, 'loma').traits.avaricia).toBe(100)
    expect(group(faction, 'vado').traits.avaricia).toBe(45)
    expect(group(faction, 'rio').traits).toEqual({ avaricia: 0, firmeza: 67 })
    expect(group(faction, 'vado').stirred).toEqual({ 'rasgo.avaricia': MONTH })
  })

  it('de la comunidad alcanza a todos los grupos', () => {
    const { faction } = run([{ rasgo: 'firmeza', de: 'comunidad', cambia: 5 }])
    expect(faction.groups.map((g) => g.traits.firmeza)).toEqual([65, 45, 55])
  })

  it('un recuerdo gana puntos a costa de los otros y siempre suma 100', () => {
    const before = only('loma', { memories: { puente: { descuido: 60, sabotaje: 30, suerte: 10 } } })
    const shares = group(run([{ recuerdo: 'puente', hacia: 'suerte', de: 'grupo', cambia: 20 }], before).faction, 'loma').memories.puente
    expect(shares.descuido).toBeCloseTo(46.67, 1)
    expect(shares.sabotaje).toBeCloseTo(23.33, 1)
    expect(shares.suerte).toBeCloseTo(30)
  })

  it('quitarle puntos a un recuerdo que tenía todos los reparte parejo', () => {
    const before = only('loma', { memories: { puente: { descuido: 100, sabotaje: 0, suerte: 0 } } })
    expect(group(run([{ recuerdo: 'puente', hacia: 'descuido', de: 'grupo', cambia: -20 }], before).faction, 'loma').memories.puente).toEqual({
      descuido: 80, sabotaje: 10, suerte: 10,
    })
  })

  it('cambia vínculos en un solo sentido; sin "de", desde el grupo', () => {
    const { faction } = run([{ vinculo: 'otro', cambia: -15 }, { vinculo: 'lider', de: 'comunidad', cambia: 4 }, { vinculo: 'otras-comunidades', de: 'otro', cambia: -200 }])
    expect(group(faction, 'loma').bonds).toMatchObject({ vado: -5, rio: 14 })
    expect(group(faction, 'vado').bonds).toEqual({ rio: 14, loma: 10, sur: -100 })
    expect(group(faction, 'rio').bonds).toEqual(group(start(), 'rio').bonds)
    expect(group(faction, 'vado').stirred['vinculo.sur']).toBe(MONTH)
  })

  it('suma o saca comida sin pasar de los topes', () => {
    expect(run([{ 'meses-de-comida': 1 }]).faction.food).toBe(72 + 24)
    expect(run([{ 'meses-de-comida': -9 }]).faction.food).toBe(0)
    expect(run([{ 'meses-de-comida': 90 }]).faction.food).toBe(24 * 8)
  })

  it('suma o saca viviendas sin bajar de cero', () => {
    expect(run([{ viviendas: 2 }]).faction.houses).toBe(7)
    expect(run([{ viviendas: -9 }]).faction.houses).toBe(0)
  })

  it('cambia la población por fracción', () => {
    expect(populationOf(run([{ poblacion: 0.5, de: 'comunidad' }]).faction)).toBe(36)
    expect(group(run([{ poblacion: -0.25, de: 'grupo' }]).faction, 'loma').members).toBe(6)
  })

  it('perder a toda la gente extingue al grupo y lo cuenta', () => {
    const { faction, entries } = run([{ poblacion: -1, de: 'grupo' }])
    expect(faction.groups.map((g) => g.id)).toEqual(['rio', 'vado'])
    expect(entries.map((e) => e.kind)).toEqual(['extincion'])
  })

  it('pasa la reserva al depósito', () => {
    const { faction } = run([{ 'pasar-reserva': 0.5 }], only('loma', { reserve: 40 }))
    expect(group(faction, 'loma').reserve).toBe(20)
    expect(faction.food).toBe(92)
  })

  it('pone y saca marcas, de un grupo o de la comunidad', () => {
    const { faction } = run([{ marca: 'reliquia', de: 'comunidad' }, { marca: 'deudor', de: 'grupo' }, { marca: 'deudor', de: 'grupo' }])
    expect(faction.marks).toEqual(['reliquia'])
    expect(group(faction, 'loma').marks).toEqual(['deudor'])
    expect(group(run([{ marca: 'deudor', de: 'grupo', quitar: true }], faction).faction, 'loma').marks).toEqual([])
  })

  it('planta un secreto y revela otro', () => {
    const { faction } = run([{ secreto: 'cortaron-la-soga', de: 'otro' }, { revelar: 'grupo' }])
    expect(group(faction, 'vado').secret).toBe('cortaron-la-soga')
    expect(group(faction, 'loma')).toMatchObject({ secret: null, marks: ['revelado-cortaron-la-soga'] })
    expect(group(run([{ revelar: 'otro' }]).faction, 'vado').marks).toEqual([])
  })

  it('un grupo se va y nadie conserva vínculos con él', () => {
    const { faction, entries } = run([{ irse: 'grupo' }])
    expect(faction.groups.map((g) => g.id)).toEqual(['rio', 'vado'])
    expect(faction.groups.every((g) => !('loma' in g.bonds))).toBe(true)
    expect(entries).toEqual([])
  })

  it('si se va el grupo del líder, asume otro en el mismo mes', () => {
    const { faction, entries } = applyEffects(scenario, start(), { groupId: 'rio' }, [{ irse: 'grupo' }], MONTH, 1)
    expect(['loma', 'vado']).toContain(faction.leader!.groupId)
    expect(entries.map((e) => [e.kind, e.month])).toEqual([['asume', MONTH]])
  })

  it('si se va el último grupo, la comunidad queda vacía sin error', () => {
    const alone = { ...start(), groups: [group(start(), 'loma')] }
    const { faction, entries } = run([{ irse: 'grupo' }, { rasgo: 'firmeza', de: 'comunidad', cambia: 5 }, { 'meses-de-comida': 3 }], alone)
    expect(faction).toMatchObject({ groups: [], leader: null })
    expect(entries.map((e) => e.kind)).toEqual(['vacia'])
  })

  it('depone al líder y su grupo no vuelve a asumir', () => {
    const { faction, entries } = run([{ deponer: true }])
    expect(faction.leader!.groupId).not.toBe('rio')
    expect(entries.map((e) => e.kind)).toEqual(['asume'])
  })

  it('programa otro evento para el mismo destinatario, dentro del plazo', () => {
    const months = new Set<number>()
    for (let seed = 1; seed <= 60; seed++) {
      const [scheduled] = run([{ programar: 'deuda', 'en-meses': [2, 4] }], start(), seed).faction.scheduled
      expect(scheduled).toMatchObject({ eventId: 'deuda', target })
      months.add(scheduled.month - MONTH)
    }
    expect([...months].sort()).toEqual([2, 3, 4])
  })
})
