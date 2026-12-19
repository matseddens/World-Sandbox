import { parseDatum, type Condition } from '../contracts/events.ts'
import type { Scenario } from '../contracts/scenario.ts'
import { monthOfYear, yearOf, type EventTarget, type FactionState, type GroupState } from '../contracts/state.ts'
import { ageOf, OWN_GROUP_BOND } from './leader.ts'
import { averageMemories, averageTraits, bondToOthers, monthsOfFood, populationOf } from './measure.ts'

/** Lo que vale «meses desde el hambre» si nunca la hubo. */
const NEVER = 9999

type Value = number | string | boolean | null

/** Valor de un dato como `grupo.rasgo.fuerza`; null si a quien se le pregunta no está. */
export function readDatum(scenario: Scenario, faction: FactionState, month: number, target: EventTarget, path: string): Value {
  const datum = parseDatum(path)
  if (!datum) throw new Error(`No existe el dato "${path}".`)
  const { subject, field, key = '', part = '' } = datum

  if (subject === 'mundo') return field === 'mes' ? monthOfYear(month) : field === 'año' ? yearOf(month) : month
  if (subject === 'lider') {
    const group = faction.groups.find((candidate) => candidate.id === faction.leader?.groupId)
    if (!faction.leader || !group) return null
    return field === 'edad' ? ageOf(faction.leader, month) : group.traits[key]
  }
  if (subject === 'grupo' || subject === 'otro') {
    const id = subject === 'grupo' ? target.groupId : target.otherId
    const group = faction.groups.find((candidate) => candidate.id === id)
    return group ? readGroup(scenario, faction, target, group, field, key, part) : null
  }

  switch (field) {
    case 'meses-de-comida': return monthsOfFood(faction, scenario.rules)
    case 'poblacion': return populationOf(faction)
    case 'grupos': return faction.groups.length
    case 'viviendas': return faction.houses
    case 'ocupacion': return populationOf(faction) / Math.max(1, faction.houses * scenario.rules.peoplePerHouse)
    case 'meses-desde-hambre': return faction.hungerMonth === null ? NEVER : month - faction.hungerMonth
    case 'prioridad': return faction.priority
    case 'rasgo': return averageTraits(faction)[key] ?? null
    case 'recuerdo': return averageMemories(faction)[key]?.[part] ?? null
    case 'vinculo': return bondToOthers(faction, otherFactionIds(scenario, faction)) ?? 0
    case 'marca': return faction.marks.includes(key)
    default: return Object.hasOwn(faction.lastEvents, key)
  }
}

function readGroup(scenario: Scenario, faction: FactionState, target: EventTarget, group: GroupState, field: string, key: string, part: string): Value {
  switch (field) {
    case 'miembros': return group.members
    case 'reserva': return group.reserve
    case 'rasgo': return group.traits[key]
    case 'recuerdo': return group.memories[key][part]
    case 'marca': return group.marks.includes(key)
    case 'secreto': return group.secret
    case 'es-del-lider': return group.id === faction.leader?.groupId
    default: {
      if (key === 'otras-comunidades') {
        const ids = otherFactionIds(scenario, faction)
        return ids.reduce((total, id) => total + (group.bonds[id] ?? 0), 0) / Math.max(1, ids.length)
      }
      const id = key === 'lider' ? faction.leader?.groupId : key === 'otro' ? target.otherId : target.groupId
      if (id === undefined) return null
      return id === group.id ? OWN_GROUP_BOND : (group.bonds[id] ?? 0)
    }
  }
}

export function otherFactionIds(scenario: Scenario, faction: FactionState): string[] {
  return scenario.factions.map((other) => other.id).filter((id) => id !== faction.id)
}

/** ¿Se cumple la condición para este destinatario? */
export function evaluate(scenario: Scenario, faction: FactionState, month: number, target: EventTarget, condition: Condition): boolean {
  const holds = (inner: Condition) => evaluate(scenario, faction, month, target, inner)
  if ('todas' in condition) return condition.todas.every(holds)
  if ('alguna' in condition) return condition.alguna.some(holds)
  if ('ninguna' in condition) return !condition.ninguna.some(holds)

  const value = readDatum(scenario, faction, month, target, condition.dato)
  if (condition.es !== undefined) {
    // «Tiene secreto»: alcanza con que haya alguno.
    const isAnySecret = condition.dato.endsWith('.secreto') && typeof condition.es === 'boolean'
    return isAnySecret ? (value !== null) === condition.es : value === condition.es
  }
  if (typeof value !== 'number') return false
  return (condition.mayor === undefined || value > condition.mayor) && (condition.menor === undefined || value < condition.menor)
}
