import type { Lever } from '../contracts/community.ts'
import type { Scenario } from '../contracts/scenario.ts'
import { clamp } from './measure.ts'

/** Base y límites de cada palanca: ningún escenario puede llevarla más allá. */
const RANGES: Record<Lever, { base: number; min: number; max: number }> = {
  desvio: { base: 0, min: 0, max: 0.5 },
  trabajo: { base: 1, min: 0.5, max: 1.5 },
  'gasto-ritual': { base: 0, min: 0, max: 0.3 },
  nacimientos: { base: 1, min: 0.5, max: 1.5 },
  division: { base: 0, min: 4, max: 30 },
  'apoyo-lider': { base: 0, min: -50, max: 50 },
}

/** Valor de una palanca para un grupo: la base más lo que suma cada rasgo conectado. */
export function leverValue(scenario: Scenario, lever: Lever, traits: Record<string, number>): number {
  const { base, min, max } = RANGES[lever]
  let value = lever === 'division' ? scenario.grupos.dividirCon : base
  for (const link of scenario.conexiones) {
    if (link.palanca === lever) value += link.en0 + ((link.en100 - link.en0) * traits[link.rasgo]) / 100
  }
  return clamp(value, min, max)
}
