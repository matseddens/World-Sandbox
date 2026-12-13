import { escapeHtml } from './html.ts'

const BINS = 20
const WIDTH = 240
const HEIGHT = 44

interface HistogramOptions {
  values: readonly number[]
  min: number
  max: number
  /** Valor del año 0, para ver cuánto se movieron. */
  start: number | null
  color: string
  /** De qué es, para quien lo lee sin verlo. */
  label: string
}

/** Cuántas corridas terminaron en cada tramo, con una marca donde empezó la historia. */
export function histogram({ values, min, max, start, color, label }: HistogramOptions): string {
  const span = max - min || 1
  const binOf = (value: number) => Math.min(BINS - 1, Math.max(0, Math.floor(((value - min) / span) * BINS)))
  const counts = new Array<number>(BINS).fill(0)
  for (const value of values) counts[binOf(value)]++
  const top = Math.max(1, ...counts)
  const slot = WIDTH / BINS

  const bars = counts.map((count, i) => {
    const from = Math.round(min + (i * span) / BINS)
    const to = Math.round(min + ((i + 1) * span) / BINS)
    const height = count === 0 ? 0 : Math.max(2, (count / top) * (HEIGHT - 4))
    const x = i * slot + 1
    const y = HEIGHT - height
    const width = slot - 2
    const r = Math.min(3, height)
    const bar = count === 0 ? '' : `<path fill="${escapeHtml(color)}" d="M${x} ${HEIGHT}V${y + r}q0 ${-r} ${r} ${-r}h${width - 2 * r}q${r} 0 ${r} ${r}V${HEIGHT}z"/>`
    const tip = `De ${from} a ${to}: ${count} ${count === 1 ? 'corrida' : 'corridas'}`
    return `<g data-tip="${tip}"><rect x="${i * slot}" width="${slot}" height="${HEIGHT}" fill="transparent"/>${bar}</g>`
  })
  const mark = start === null ? '' : startMark(((Math.min(max, Math.max(min, start)) - min) / span) * WIDTH, start)
  return `<svg class="hist" viewBox="-4 0 ${WIDTH + 8} ${HEIGHT + 9}" role="img" aria-label="${escapeHtml(`${label}: ${describe(values, start)}`)}">${bars.join('')}<line class="base" x1="0" x2="${WIDTH}" y1="${HEIGHT}" y2="${HEIGHT}"/>${mark}</svg>`
}

function startMark(x: number, start: number): string {
  const at = Math.round(x * 10) / 10
  return `<path class="start" data-tip="Año 0: ${Math.round(start)}" d="M${at} ${HEIGHT + 1}l4 7h-8z"/>`
}

function describe(values: readonly number[], start: number | null): string {
  if (values.length === 0) return 'sin datos'
  const { low, middle, high } = spreadOf(values)
  return `la mitad de las corridas termina por debajo de ${middle}, y casi todas entre ${low} y ${high}${start === null ? '' : `; empezó en ${Math.round(start)}`}`
}

/** El valor del medio y el tramo donde cae el 80 % de las corridas. */
export function spreadOf(values: readonly number[]): { low: number; middle: number; high: number } {
  const sorted = [...values].sort((a, b) => a - b)
  const at = (share: number) => Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))])
  return { low: at(0.1), middle: at(0.5), high: at(0.9) }
}
