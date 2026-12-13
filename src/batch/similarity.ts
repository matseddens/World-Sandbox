import type { FactionSummary } from '../contracts/state.ts'
import type { RunRecord } from './run.ts'

/** Más grupos que estos ya no ayudan a leer. */
const MAX_GROUPS = 6
/** Una corrida queda sola si sus vecinas están más lejos que esta parte de la distancia media del lote. */
const LONER_ABOVE = 0.8
/** Con menos corridas que estas no es un grupo: no se parecen a ninguna. */
const MIN_GROUP = 3

export interface Measure {
  factionId: string
  kind: 'rasgo' | 'recuerdo' | 'vinculo' | 'poblacion'
  /** Rasgo o recuerdo; vacío en los demás. */
  key: string
  /** Interpretación, en los recuerdos. */
  part: string
  /** Un valor por corrida; null si esa comunidad terminó vacía. */
  values: (number | null)[]
}

/** Cómo terminó cada comunidad en cada corrida, medida por medida. */
export function finalMeasures(records: readonly RunRecord[]): Measure[] {
  const measures = new Map<string, Measure>()
  records.forEach((record, run) => {
    for (const faction of record.summaries.at(-1)?.factions ?? []) {
      for (const { kind, key, part, value } of valuesOf(faction)) {
        const id = [faction.id, kind, key, part].join('/')
        if (!measures.has(id)) measures.set(id, { factionId: faction.id, kind, key, part, values: records.map(() => null) })
        measures.get(id)!.values[run] = value
      }
    }
  })
  return [...measures.values()]
}

function valuesOf(faction: FactionSummary): { kind: Measure['kind']; key: string; part: string; value: number }[] {
  const population = { kind: 'poblacion' as const, key: '', part: '', value: faction.population }
  if (faction.population === 0) return [population]
  return [
    ...Object.entries(faction.traits).map(([key, value]) => ({ kind: 'rasgo' as const, key, part: '', value })),
    ...Object.entries(faction.memories).flatMap(([key, shares]) => Object.entries(shares).map(([part, value]) => ({ kind: 'recuerdo' as const, key, part, value }))),
    ...(faction.bondToOthers === null ? [] : [{ kind: 'vinculo' as const, key: '', part: '', value: faction.bondToOthers }]),
    population,
  ]
}

/** Cada medida llevada a 0–1 según lo que varió en el lote. Las de una comunidad vacía quedan lejos de todas. */
function positions(records: readonly RunRecord[]): number[][] {
  const scaled = finalMeasures(records).map(({ values }) => {
    const known = values.filter((value) => value !== null)
    const min = Math.min(...known)
    const range = Math.max(...known) - min
    return values.map((value) => (value === null ? -1 : range === 0 ? 0 : (value - min) / range))
  })
  return records.map((_, run) => scaled.map((values) => values[run]))
}

function distance(a: readonly number[], b: readonly number[]): number {
  return a.reduce((total, value, i) => total + Math.abs(value - b[i]), 0)
}

/**
 * Agrupa las corridas que terminan parecido. Primero aparta las que no tienen
 * a nadie cerca; con el resto une de a pares los grupos que menos se dispersan
 * al juntarse (método de Ward), hasta que quedan pocos y distintos.
 */
export function groupRuns(records: readonly RunRecord[]): { groups: number[][]; loners: number[] } {
  const points = positions(records)
  const all = points.map((a) => points.map((b) => distance(a, b)))
  const pairs = (points.length * (points.length - 1)) / 2
  const mean = pairs === 0 ? 0 : all.flat().reduce((total, value) => total + value, 0) / 2 / pairs

  const near = MIN_GROUP - 1
  const isAlone = (run: number) => {
    const others = all[run].filter((_, other) => other !== run).sort((a, b) => a - b)
    return others.length < near || others.slice(0, near).reduce((total, value) => total + value, 0) / near > LONER_ABOVE * mean
  }
  const clusters = points.map((_, run) => [run]).filter(([run]) => !isAlone(run))
  const costs = clusters.map(([a]) => clusters.map(([b]) => all[a][b] ** 2))

  while (clusters.length > 1) {
    let best = { a: 0, b: 1, cost: Infinity }
    for (let a = 0; a < clusters.length; a++) {
      for (let b = a + 1; b < clusters.length; b++) if (costs[a][b] < best.cost) best = { a, b, cost: costs[a][b] }
    }
    if (clusters.length <= MAX_GROUPS && best.cost > mean ** 2) break

    const { a, b, cost } = best
    const [sizeA, sizeB] = [clusters[a].length, clusters[b].length]
    for (let i = 0; i < clusters.length; i++) {
      const size = clusters[i].length
      const joined = ((sizeA + size) * costs[a][i] + (sizeB + size) * costs[b][i] - size * cost) / (sizeA + sizeB + size)
      costs[a][i] = joined
      costs[i][a] = joined
    }
    clusters[a] = [...clusters[a], ...clusters[b]]
    clusters.splice(b, 1)
    costs.splice(b, 1)
    for (const row of costs) row.splice(b, 1)
  }

  const groups = clusters
    .filter((cluster) => cluster.length >= MIN_GROUP)
    .map((cluster) => cluster.sort((a, b) => a - b))
    .sort((a, b) => b.length - a.length || a[0] - b[0])
  const grouped = new Set(groups.flat())
  return { groups, loners: records.map((_, run) => run).filter((run) => !grouped.has(run)) }
}

/** La corrida más cercana a todas las de su grupo: la que mejor lo cuenta. */
export function typicalOf(records: readonly RunRecord[], members: readonly number[]): number {
  const points = positions(records)
  const spread = (run: number) => members.reduce((total, other) => total + distance(points[run], points[other]), 0)
  return members.reduce((best, run) => (spread(run) < spread(best) ? run : best))
}
