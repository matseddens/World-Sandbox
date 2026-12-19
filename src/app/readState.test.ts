import { describe, expect, it } from 'vitest'
import type { HistoryEntry } from '../contracts/state.ts'
import { resolveEvent } from '../simulation/events.ts'
import { depositEvents, fixtureScenario } from '../simulation/fixture.ts'
import { createInitialState } from '../simulation/step.ts'
import { lastShown, leaderLine, pendingCard } from './readState.ts'

const scenario = fixtureScenario((raw) => Object.assign(raw, { eventos: depositEvents() }))
const state = createInitialState(scenario, 3, 'norte')
const entry = (month: number, kind: HistoryEntry['kind'], text: string): HistoryEntry => ({ id: `${kind}-${month}`, month, kind, factionId: 'norte', text })

describe('lo que el panel lee del estado', () => {
  it('la última entrada salta las omitidas y las viviendas, que ya están en la tabla', () => {
    expect(lastShown(scenario, [entry(1, 'llegada', 'Llegan.'), entry(2, 'omitido', '')])?.text).toBe('Llegan.')
    expect(lastShown(scenario, [entry(1, 'evento', 'Hubo boda.'), entry(2, 'vivienda', 'Otra casa.')])?.text).toBe('Hubo boda.')
    expect(lastShown(scenario, [entry(2, 'omitido', '')])).toBeNull()
  })

  it('la última entrada dice a quién le pasó', () => {
    const { name, color } = scenario.factions[0]
    expect(lastShown(scenario, [entry(1, 'evento', 'Hubo boda.')])).toMatchObject({ community: name, color })
  })

  it('del líder dice nombre, grupo y edad de ahora', () => {
    const faction = { ...state.factions[0], leader: { name: 'Ana', bornMonth: -12 * 40, groupId: state.factions[0].groups[0].id } }
    const { name } = faction.groups[0]
    const { uno } = scenario.vocabulario.grupo
    expect(leaderLine(scenario, faction, 0)).toBe(`Ana, ${uno} ${name}, 40 años`)
    expect(leaderLine(scenario, faction, 11)).toContain('40 años')
    expect(leaderLine(scenario, faction, 12)).toContain('41 años')
    expect(leaderLine(scenario, { ...faction, leader: null }, 0)).toBeNull()
  })

  it('la tarjeta completa los nombres y no trae efectos ni números', () => {
    const groupId = state.factions[0].groups[0].id
    const event = scenario.eventos[0]
    const waiting = { ...state, pending: { factionId: 'norte', eventId: event.id, target: { groupId } } }
    const card = pendingCard(scenario, waiting)!
    expect(card.community).toBe(scenario.factions[0].name)
    expect(card.options.map((option) => option.id)).toEqual(event.opciones.map((option) => option.id))
    expect(JSON.stringify(card)).not.toMatch(/[{]\w+[}]|efectos|afines/)
    expect(pendingCard(scenario, state)).toBeNull()

    const answered = resolveEvent(scenario, waiting, waiting.pending, card.options[0].id, 'jugador')
    expect(pendingCard(scenario, answered)).toBeNull()
  })
})
