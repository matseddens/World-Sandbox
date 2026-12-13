import { createRandom, deriveSeed, type Random } from '../contracts/random.ts'

/** Para qué se usa el azar. Cada asunto tiene su propia secuencia. */
export type Topic = 'cosecha' | 'nacimientos' | 'muertes' | 'hambre' | 'grupos' | 'lider' | 'relevo' | 'evento' | 'efectos' | 'politica'

/**
 * Azar de un mes, una comunidad y un asunto. Como no depende de lo que pasó
 * antes, con la misma semilla la cosecha es la misma aunque se decida otra
 * cosa: dos mundos pueden diferir solo en una decisión.
 */
export function stream(seed: number, month: number, factionId: string, topic: Topic): Random {
  return createRandom(deriveSeed(seed, `${topic}:${factionId}:${month}`))
}
