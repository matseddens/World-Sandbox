import { z } from 'zod'

/** Piezas con las que un escenario describe a su gente (diseño de WS-06, parte 1). */

const id = z.string().min(1)
const text = z.string().min(1)
/** Valor de un rasgo, de 0 a 100. */
const level = z.number().min(0).max(100)
const bond = z.number().min(-100).max(100)
const share = z.number().min(0).max(1)

/** Lo que un rasgo puede mover todos los meses. Sumar una palanca requiere programar; sumar un rasgo, no. */
export const LEVERS = ['desvio', 'trabajo', 'gasto-ritual', 'nacimientos', 'division', 'apoyo-lider'] as const
export type Lever = (typeof LEVERS)[number]

/** Textos del motor y los huecos que cada uno puede usar. */
export const TEXT_SLOTS = {
  llegada: ['comunidad', 'lugar'],
  vivienda: ['comunidad', 'cantidad'],
  hambre: ['comunidad', 'muertes'],
  division: ['comunidad', 'grupo', 'otro'],
  extincion: ['comunidad', 'grupo'],
  vacia: ['comunidad'],
  asume: ['comunidad', 'grupo', 'lider'],
  muere: ['comunidad', 'grupo', 'lider', 'edad'],
  depuesto: ['comunidad', 'grupo', 'lider'],
  relevo: ['comunidad'],
} as const
export type TextKey = keyof typeof TEXT_SLOTS
const textKeys = Object.keys(TEXT_SLOTS) as TextKey[]

export const vocabularySchema = z.strictObject({
  grupo: z.strictObject({ uno: text, varios: text }),
  /** Lo que se consume: alimento, aire, agua. */
  recurso: text,
  viviendas: text,
  textos: z.record(z.enum(textKeys), text),
})

export const traitSchema = z.strictObject({
  id,
  nombre: text,
  /** Cómo es alguien en cada extremo de la barra. */
  bajo: text,
  alto: text,
  /** Valor al que vuelve con las generaciones, y cuánto se acerca en cada una. */
  reposo: level,
  desgaste: share,
})

/** Algo del pasado que cada grupo cuenta a su manera: 100 puntos repartidos entre interpretaciones. */
export const memorySchema = z.strictObject({
  id,
  pregunta: text,
  interpretaciones: z.array(z.strictObject({ id, nombre: text })).min(2),
  desgaste: share,
})

export const leverLinkSchema = z.strictObject({ rasgo: id, palanca: z.enum(LEVERS), en0: z.number(), en100: z.number() })

export const groupRulesSchema = z.strictObject({
  /** Con cuántos miembros un grupo se parte en dos. */
  dividirCon: z.number().int().min(4).max(30),
  vinculoHermano: bond,
  /** Vínculo del año 0 entre grupos de la misma comunidad, si no se escribe otro. */
  vinculoInicial: bond,
})

export const leaderSchema = z.strictObject({
  /** Rasgos que hacen a alguien buen candidato. */
  rasgos: z.array(id).min(1),
  edadInicial: z.tuple([z.number().positive(), z.number().positive()]),
  /** Probabilidad anual de morir desde cada edad. */
  mortalidad: z.array(z.strictObject({ desde: z.number().nonnegative(), anual: z.number().nonnegative() })).min(1),
  apoyoMinimo: z.number(),
  mesesSinApoyo: z.number().int().positive(),
})

export const generationSchema = z.strictObject({
  cadaAños: z.number().int().positive(),
  /** Cuánto se parece cada grupo al resto después del relevo. */
  acercamiento: share,
  azar: z.number().nonnegative(),
  desgasteVinculos: share,
  /** Lo que un evento movió en estos últimos años no se desgasta. */
  reavivadoAños: z.number().nonnegative(),
})

export const policySchema = z.strictObject({
  /** Cuánto pesa el líder frente a su comunidad al decidir. */
  pesoLider: share,
  azar: z.number().nonnegative(),
  /** Meses de comida que dejan tranquila a la comunidad. */
  reservaComoda: z.number().positive(),
  /** Qué rasgos empujan a construir. */
  construccion: z.record(z.string(), z.number()),
})

export const secretSchema = z.strictObject({ id, texto: text })

export const groupSchema = z.strictObject({
  id,
  nombre: text,
  miembros: z.number().int().positive(),
  rasgos: z.record(z.string(), level),
  recuerdos: z.record(z.string(), z.record(z.string(), level)),
  vinculos: z.record(z.string(), bond).optional(),
  secreto: id.optional(),
})

export type TraitDef = z.infer<typeof traitSchema>
export type MemoryDef = z.infer<typeof memorySchema>
export type LeverLink = z.infer<typeof leverLinkSchema>

/** Huecos `{así}` de un texto que no figuran entre los permitidos. */
export function unknownSlots(template: string, allowed: readonly string[]): string[] {
  return [...template.matchAll(/\{([^{}]*)\}/g)].map((match) => match[1]).filter((slot) => !allowed.includes(slot))
}
