import type { Effect, Who } from '../contracts/events.ts'
import type { Scenario } from '../contracts/scenario.ts'
import type { EventTarget, FactionState, GroupState, HistoryEntry } from '../contracts/state.ts'
import { otherFactionIds } from './conditions.ts'
import { extinguishGroups, removeGroup } from './groups.ts'
import { historyEntry } from './history.ts'
import { electLeader, leaderEntries } from './leader.ts'
import { clamp, populationOf, round1, roundRandom } from './measure.ts'
import { stream } from './streams.ts'

/**
 * Aplica los efectos en orden y deja a la comunidad en regla: sin grupos
 * vacíos y con alguien al frente. Devuelve también lo que eso sumó al historial.
 */
export function applyEffects(
  scenario: Scenario,
  faction: FactionState,
  target: EventTarget,
  effects: readonly Effect[],
  month: number,
  seed: number,
): { faction: FactionState; entries: HistoryEntry[] } {
  const random = stream(seed, month, faction.id, 'efectos')
  let current = faction
  let deposed: string | undefined
  for (const effect of effects) {
    if ('deponer' in effect) deposed = current.leader?.groupId
    else current = applyEffect(scenario, current, target, effect, month, random)
  }

  const { faction: left, entries } = extinguishGroups(scenario, current, month)
  if (left.groups.length === 0) return { faction: { ...left, leader: null }, entries: [...entries, historyEntry(scenario, 'vacia', faction.id, month)] }

  const hasLeader = left.groups.some((group) => group.id === left.leader?.groupId)
  if (hasLeader && deposed === undefined) return { faction: left, entries }
  const led = electLeader(scenario, left, month, seed, deposed)
  return { faction: led, entries: [...entries, ...leaderEntries(scenario, led, month)] }
}

function applyEffect(scenario: Scenario, faction: FactionState, target: EventTarget, effect: Effect, month: number, random: () => number): FactionState {
  const idsOf = (who: Who): (string | undefined)[] => {
    if (who === 'comunidad') return faction.groups.map((group) => group.id)
    return [who === 'grupo' ? target.groupId : who === 'otro' ? target.otherId : faction.leader?.groupId]
  }
  const change = (who: Who, update: (group: GroupState) => GroupState): FactionState => {
    const ids = idsOf(who)
    return { ...faction, groups: faction.groups.map((group) => (ids.includes(group.id) ? update(group) : group)) }
  }

  if ('rasgo' in effect) {
    const key = effect.rasgo
    return change(effect.de, (group) => ({
      ...group,
      traits: { ...group.traits, [key]: clamp(group.traits[key] + effect.cambia, 0, 100) },
      stirred: { ...group.stirred, [`rasgo.${key}`]: month },
    }))
  }
  if ('recuerdo' in effect) {
    const key = effect.recuerdo
    return change(effect.de, (group) => ({
      ...group,
      memories: { ...group.memories, [key]: shiftMemory(group.memories[key], effect.hacia, effect.cambia) },
      stirred: { ...group.stirred, [`recuerdo.${key}`]: month },
    }))
  }
  if ('vinculo' in effect) {
    const targets = effect.vinculo === 'otras-comunidades' ? otherFactionIds(scenario, faction) : idsOf(effect.vinculo)
    return change(effect.de ?? 'grupo', (group) => {
      const bonds = { ...group.bonds }
      const stirred = { ...group.stirred }
      for (const id of targets) {
        if (id === undefined || id === group.id) continue
        bonds[id] = clamp((bonds[id] ?? 0) + effect.cambia, -100, 100)
        stirred[`vinculo.${id}`] = month
      }
      return { ...group, bonds, stirred }
    })
  }
  if ('poblacion' in effect) {
    return change(effect.de, (group) => {
      const people = roundRandom(group.members * Math.abs(effect.poblacion), random())
      return { ...group, members: Math.max(0, group.members + (effect.poblacion < 0 ? -people : people)) }
    })
  }
  if ('marca' in effect) {
    const mark = (marks: string[]) => [...marks.filter((other) => other !== effect.marca), ...(effect.quitar ? [] : [effect.marca])]
    if (effect.de === 'comunidad') return { ...faction, marks: mark(faction.marks) }
    return change(effect.de, (group) => ({ ...group, marks: mark(group.marks) }))
  }
  if ('secreto' in effect) return change(effect.de, (group) => ({ ...group, secret: effect.secreto }))
  if ('revelar' in effect) {
    return change(effect.revelar, (group) => {
      if (group.secret === null) return group
      const mark = `revelado-${group.secret}`
      return { ...group, secret: null, marks: [...group.marks.filter((other) => other !== mark), mark] }
    })
  }
  if ('irse' in effect) {
    const [id] = idsOf(effect.irse)
    return id === undefined ? faction : removeGroup(faction, id)
  }
  if ('viviendas' in effect) return { ...faction, houses: Math.max(0, faction.houses + effect.viviendas) }
  if ('meses-de-comida' in effect) return addFood(scenario, faction, effect['meses-de-comida'] * populationOf(faction) * scenario.rules.foodPerPerson)
  if ('pasar-reserva' in effect) {
    const who = effect.de ?? 'grupo'
    const ids = idsOf(who)
    const given = faction.groups.reduce((total, group) => total + (ids.includes(group.id) ? group.reserve : 0), 0) * effect['pasar-reserva']
    return addFood(scenario, change(who, (group) => ({ ...group, reserve: round1(group.reserve * (1 - effect['pasar-reserva'])) })), given)
  }
  if ('programar' in effect) {
    const [first, last] = effect['en-meses']
    const due = month + first + Math.floor(random() * (last - first + 1))
    return { ...faction, scheduled: [...faction.scheduled, { eventId: effect.programar, month: due, target }] }
  }
  return faction
}

function addFood(scenario: Scenario, faction: FactionState, amount: number): FactionState {
  const room = populationOf(faction) * scenario.rules.foodPerPerson * scenario.rules.storageMonths
  return { ...faction, food: round1(clamp(faction.food + amount, 0, room)) }
}

/** Mueve puntos hacia una interpretación y los descuenta de las otras en proporción. */
function shiftMemory(shares: Record<string, number>, toward: string, amount: number): Record<string, number> {
  const before = shares[toward]
  const after = clamp(before + amount, 0, 100)
  const others = Object.keys(shares).length - 1
  return Object.fromEntries(
    Object.entries(shares).map(([key, share]) => {
      if (key === toward) return [key, after]
      return [key, before === 100 ? (100 - after) / others : (share * (100 - after)) / (100 - before)]
    }),
  )
}
