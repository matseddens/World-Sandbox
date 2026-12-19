import { z } from 'zod'
import { unknownSlots, type MemoryDef, type TraitDef } from './community.ts'

/** Cómo un escenario describe lo que puede pasar y qué mueve cada decisión (diseño de WS-06, parte 2). */

const id = z.string().min(1)
const text = z.string().min(1)
const weight = z.number().nonnegative()
const who = z.enum(['comunidad', 'grupo', 'otro', 'lider'])
const pairMember = z.enum(['grupo', 'otro'])

export type Who = z.infer<typeof who>
export type Touches = 'comunidad' | 'grupo' | 'par'

export type Comparison = { dato: string; mayor?: number; menor?: number; es?: string | boolean }
export type Condition = { todas: Condition[] } | { alguna: Condition[] } | { ninguna: Condition[] } | Comparison

export type Effect =
  | { rasgo: string; de: Who; cambia: number }
  | { recuerdo: string; hacia: string; de: Who; cambia: number }
  | { vinculo: 'lider' | 'grupo' | 'otro' | 'otras-comunidades'; de?: Who; cambia: number }
  | { 'meses-de-comida': number }
  | { viviendas: number }
  | { poblacion: number; de: Who }
  | { 'pasar-reserva': number; de?: Who }
  | { marca: string; de: Who; quitar?: boolean }
  | { secreto: string; de: Who }
  | { revelar: 'grupo' | 'otro' }
  | { irse: 'grupo' | 'otro' }
  | { deponer: true }
  | { programar: string; 'en-meses': [number, number] }

/**
 * Elige el esquema por la clave que dice qué es el objeto, en lugar de probar
 * todos: así el error nombra el campo que está mal y no "ninguno coincide".
 */
function byMainKey<T>(noun: string, schemas: Record<string, z.ZodType>, secondary: readonly string[], several: string): z.ZodType<T> {
  return z.unknown().transform((input, ctx) => {
    const fail = (message: string) => {
      ctx.addIssue({ code: 'custom', message })
      return z.NEVER
    }
    if (typeof input !== 'object' || input === null) return fail(`${noun}: tiene que ser un objeto`)
    const keys = Object.keys(input)
    const main = keys.filter((key) => Object.hasOwn(schemas, key))
    if (main.length === 0) return fail(`${noun} "${keys.find((key) => !secondary.includes(key)) ?? ''}"`)
    if (main.length > 1) return fail(`${several}, y este tiene ${main.map((key) => `"${key}"`).join(' y ')}`)

    const parsed = schemas[main[0]].safeParse(input)
    if (parsed.success) return parsed.data as T
    for (const issue of parsed.error.issues) ctx.addIssue({ code: 'custom', message: issue.message, path: issue.path })
    return z.NEVER
  }) as unknown as z.ZodType<T>
}

const conditions = z.array(z.lazy(() => conditionSchema)).min(1)
const conditionSchema: z.ZodType<Condition> = byMainKey<Condition>(
  'condición desconocida',
  {
    todas: z.strictObject({ todas: conditions }),
    alguna: z.strictObject({ alguna: conditions }),
    ninguna: z.strictObject({ ninguna: conditions }),
    dato: z.strictObject({ dato: text, mayor: z.number().optional(), menor: z.number().optional(), es: z.union([z.string(), z.boolean()]).optional() }),
  },
  ['mayor', 'menor', 'es'],
  'una condición usa una sola clave',
)

const change = z.number()
const effectSchema = byMainKey<Effect>(
  'efecto desconocido',
  {
    rasgo: z.strictObject({ rasgo: id, de: who, cambia: change }),
    recuerdo: z.strictObject({ recuerdo: id, hacia: id, de: who, cambia: change }),
    vinculo: z.strictObject({ vinculo: z.enum(['lider', 'grupo', 'otro', 'otras-comunidades']), de: who.optional(), cambia: change }),
    'meses-de-comida': z.strictObject({ 'meses-de-comida': change }),
    viviendas: z.strictObject({ viviendas: z.number().int() }),
    poblacion: z.strictObject({ poblacion: z.number().min(-1).max(1), de: who }),
    'pasar-reserva': z.strictObject({ 'pasar-reserva': z.number().min(0).max(1), de: who.optional() }),
    marca: z.strictObject({ marca: id, de: who, quitar: z.boolean().optional() }),
    secreto: z.strictObject({ secreto: id, de: who }),
    revelar: z.strictObject({ revelar: pairMember }),
    irse: z.strictObject({ irse: pairMember }),
    deponer: z.strictObject({ deponer: z.literal(true) }),
    programar: z.strictObject({ programar: id, 'en-meses': z.tuple([z.number().int().positive(), z.number().int().positive()]) }),
  },
  ['de', 'hacia', 'cambia', 'quitar', 'en-meses'],
  'un efecto hace una sola cosa',
)

const optionSchema = z.strictObject({
  id,
  texto: text,
  /** La frase que queda en la línea de tiempo si se elige. */
  relato: text,
  /** Qué rasgos empujan a elegirla, y cuánto. */
  afines: z.record(z.string(), z.number()).optional(),
  efectos: z.array(effectSchema),
})

export const eventSchema = z.strictObject({
  id,
  toca: z.enum(['comunidad', 'grupo', 'par']),
  cuando: conditionSchema.optional(),
  /** Qué tan probable es frente a los otros posibles. Con 0 solo ocurre si otro lo programa. */
  peso: weight,
  /** Multiplica el peso según un rasgo de la comunidad. */
  pesoPor: z.strictObject({ rasgo: id, en0: weight, en100: weight }).optional(),
  /** Meses hasta que pueda repetirse en la misma comunidad. */
  pausa: z.number().int().nonnegative(),
  raro: z.boolean().optional(),
  /** Una vez en toda la corrida, en cualquier comunidad. */
  unaVez: z.boolean().optional(),
  texto: text,
  opciones: z.array(optionSchema).min(1),
})

/** Probabilidad mensual, por comunidad, de que salga algo de cada mazo. */
export const drawSchema = z.strictObject({ comun: z.number().min(0).max(1), raro: z.number().min(0).max(1) })

export type EventDef = z.infer<typeof eventSchema>
export type OptionDef = EventDef['opciones'][number]

export interface Datum {
  subject: 'mundo' | 'comunidad' | 'lider' | 'grupo' | 'otro'
  field: string
  key?: string
  part?: string
}

type Kind = 'number' | 'value'
const GROUP_FIELDS: Record<string, Kind> = {
  miembros: 'number', reserva: 'number', rasgo: 'number', recuerdo: 'number', vinculo: 'number', marca: 'value', secreto: 'value', 'es-del-lider': 'value',
}
/** Qué se puede preguntar de cada quien, y si la respuesta es un número. */
const FIELDS: Record<Datum['subject'], Record<string, Kind>> = {
  /** `mes` es el del calendario, de 1 a 12, como se ve en pantalla. */
  mundo: { mes: 'number', año: 'number', 'meses-desde-el-inicio': 'number' },
  comunidad: {
    'meses-de-comida': 'number', poblacion: 'number', grupos: 'number', viviendas: 'number', ocupacion: 'number', 'meses-desde-hambre': 'number',
    prioridad: 'value', rasgo: 'number', recuerdo: 'number', vinculo: 'number', marca: 'value', ocurrio: 'value',
  },
  lider: { edad: 'number', rasgo: 'number' },
  grupo: GROUP_FIELDS,
  otro: GROUP_FIELDS,
}
/** Cuántas partes siguen al nombre del campo: `recuerdo.<id>.<interpretación>`. */
const PARTS: Record<string, number> = { rasgo: 1, recuerdo: 2, vinculo: 1, marca: 1, ocurrio: 1 }
const BOND_KEYS: Partial<Record<Datum['subject'], readonly string[]>> = {
  comunidad: ['otras-comunidades'],
  grupo: ['lider', 'otro', 'otras-comunidades'],
  otro: ['lider', 'grupo', 'otras-comunidades'],
}

/** Lee la ruta de un dato, como `grupo.rasgo.fuerza`; null si no existe. */
export function parseDatum(path: string): Datum | null {
  const parts = path.split('.')
  const subject = Object.hasOwn(FIELDS.mundo, parts[0]) ? 'mundo' : (parts.shift() as Datum['subject'])
  const [field, ...rest] = parts
  if (!Object.hasOwn(FIELDS, subject) || field === undefined || !Object.hasOwn(FIELDS[subject], field)) return null
  if (rest.length !== (PARTS[field] ?? 0) || rest.some((part) => part === '')) return null
  if (field === 'vinculo' && !BOND_KEYS[subject]?.includes(rest[0])) return null
  return { subject, field, ...(rest[0] !== undefined && { key: rest[0] }), ...(rest[1] !== undefined && { part: rest[1] }) }
}

export type Path = readonly (string | number)[]
export type Report = (path: Path, message: string) => void

interface Declared {
  rasgos: readonly TraitDef[]
  recuerdos: readonly MemoryDef[]
  secretos: readonly { id: string }[]
  eventos: readonly EventDef[]
}

const REACH: Record<Touches, { size: number; label: string; slots: string[] }> = {
  comunidad: { size: 0, label: 'la comunidad', slots: ['comunidad', 'lider'] },
  grupo: { size: 1, label: 'un grupo', slots: ['comunidad', 'lider', 'grupo'] },
  par: { size: 2, label: 'un par', slots: ['comunidad', 'lider', 'grupo', 'otro'] },
}

/** Revisa que los eventos solo nombren cosas que existen. */
export function checkEvents(declared: Declared, report: Report): void {
  const marks = new Set(declared.secretos.map((secret) => `revelado-${secret.id}`))
  for (const event of declared.eventos) {
    for (const option of event.opciones) for (const effect of option.efectos) if ('marca' in effect && !effect.quitar) marks.add(effect.marca)
  }

  const eventIds = new Set<string>()
  declared.eventos.forEach((event, e) => {
    const path = ['eventos', e]
    if (eventIds.has(event.id)) report([...path, 'id'], `repetido "${event.id}"`)
    eventIds.add(event.id)

    const reach = REACH[event.toca]
    const checkTrait = (trait: string, at: Path) => {
      if (!declared.rasgos.some((candidate) => candidate.id === trait)) report(at, `rasgo sin declarar "${trait}"`)
    }
    const checkMemory = (memoryId: string, part: string, at: Path, partAt: Path) => {
      const memory = declared.recuerdos.find((candidate) => candidate.id === memoryId)
      if (!memory) report(at, `recuerdo sin declarar "${memoryId}"`)
      else if (!memory.interpretaciones.some((candidate) => candidate.id === part)) report(partAt, `interpretación sin declarar "${part}"`)
    }
    const checkSecret = (secret: string, at: Path) => {
      if (!declared.secretos.some((candidate) => candidate.id === secret)) report(at, `secreto sin declarar "${secret}"`)
    }
    const checkMark = (mark: string, at: Path) => {
      if (!marks.has(mark)) report(at, `ningún evento pone la marca "${mark}"`)
    }
    const checkPresent = (name: string, at: Path) => {
      const needs = name === 'otro' ? 2 : name === 'grupo' ? 1 : 0
      if (reach.size < needs) report(at, `"${name}" no existe en un evento que toca a ${reach.label}`)
    }
    const checkText = (template: string, at: Path) => {
      for (const slot of unknownSlots(template, reach.slots)) report(at, `hueco desconocido {${slot}}; puede usar ${reach.slots.map((s) => `{${s}}`).join(', ')}`)
    }

    const checkCondition = (condition: Condition, at: Path): void => {
      for (const key of ['todas', 'alguna', 'ninguna'] as const) {
        if (key in condition) (condition as Record<string, Condition[]>)[key].forEach((inner, i) => checkCondition(inner, [...at, key, i]))
      }
      if (!('dato' in condition)) return
      const datum = parseDatum(condition.dato)
      const dataAt = [...at, 'dato']
      if (!datum) return report(dataAt, `no existe el dato "${condition.dato}"`)

      checkPresent(datum.subject, dataAt)
      if (datum.field === 'vinculo') checkPresent(datum.key!, dataAt)
      if (datum.field === 'rasgo') checkTrait(datum.key!, dataAt)
      if (datum.field === 'recuerdo') checkMemory(datum.key!, datum.part!, dataAt, dataAt)
      if (datum.field === 'marca') checkMark(datum.key!, dataAt)
      if (datum.field === 'ocurrio' && !declared.eventos.some((other) => other.id === datum.key)) report(dataAt, `evento sin declarar "${datum.key}"`)
      if (datum.field === 'secreto' && typeof condition.es === 'string') checkSecret(condition.es, [...at, 'es'])

      const bounded = condition.mayor !== undefined || condition.menor !== undefined
      if (FIELDS[datum.subject][datum.field] === 'number') {
        if (!bounded || condition.es !== undefined) report(at, 'falta comparar con "mayor" o "menor"')
      } else if (bounded || condition.es === undefined) {
        report(at, 'falta comparar con "es"')
      }
    }

    const checkEffect = (effect: Effect, at: Path): void => {
      if ('de' in effect && effect.de) checkPresent(effect.de, [...at, 'de'])
      else if ('vinculo' in effect || 'pasar-reserva' in effect) checkPresent('grupo', [...at, 'de'])

      if ('rasgo' in effect) checkTrait(effect.rasgo, [...at, 'rasgo'])
      if ('recuerdo' in effect) checkMemory(effect.recuerdo, effect.hacia, [...at, 'recuerdo'], [...at, 'hacia'])
      if ('vinculo' in effect) checkPresent(effect.vinculo, [...at, 'vinculo'])
      if ('marca' in effect) checkMark(effect.marca, [...at, 'marca'])
      if ('secreto' in effect) checkSecret(effect.secreto, [...at, 'secreto'])
      if ('revelar' in effect) checkPresent(effect.revelar, [...at, 'revelar'])
      if ('irse' in effect) checkPresent(effect.irse, [...at, 'irse'])
      if ('programar' in effect) {
        const next = declared.eventos.find((other) => other.id === effect.programar)
        if (!next) report([...at, 'programar'], `evento sin declarar "${effect.programar}"`)
        // El programado hereda el destinatario: no puede necesitar más grupos de los que hay.
        else if (REACH[next.toca].size > reach.size) report([...at, 'programar'], `"${next.id}" toca a ${REACH[next.toca].label}, y este evento toca a ${reach.label}`)
        if (effect['en-meses'][0] > effect['en-meses'][1]) report([...at, 'en-meses'], 'el primer mes tiene que ser el menor')
      }
    }

    if (event.cuando) checkCondition(event.cuando, [...path, 'cuando'])
    if (event.pesoPor) checkTrait(event.pesoPor.rasgo, [...path, 'pesoPor', 'rasgo'])
    checkText(event.texto, [...path, 'texto'])

    const optionIds = new Set<string>()
    event.opciones.forEach((option, o) => {
      const at = [...path, 'opciones', o]
      if (optionIds.has(option.id)) report([...at, 'id'], `repetido "${option.id}"`)
      optionIds.add(option.id)
      checkText(option.texto, [...at, 'texto'])
      checkText(option.relato, [...at, 'relato'])
      for (const trait of Object.keys(option.afines ?? {})) checkTrait(trait, [...at, 'afines', trait])
      option.efectos.forEach((effect, i) => checkEffect(effect, [...at, 'efectos', i]))
    })
  })
}
