import type { EventDef } from '../contracts/events.ts'
import type { Scenario } from '../contracts/scenario.ts'
import { yearOf, type HistoryEntry } from '../contracts/state.ts'
import { createInitialState } from '../simulation/step.ts'
import { summarize } from '../simulation/summary.ts'
import { histogram, spreadOf } from './histogram.ts'
import { escapeHtml } from './html.ts'
import { REPORT_SCRIPT, REPORT_STYLE } from './reportStyle.ts'
import type { RunRecord } from './run.ts'
import { finalMeasures, groupRuns, typicalOf, type Measure } from './similarity.ts'

/** Cuántas diferencias se cuentan de cada grupo. */
const TRAITS_PER_GROUP = 4
/** Cosas de todos los días: se cuentan en la cabecera de la corrida, no en su línea de tiempo. */
const HIDDEN_KINDS: readonly HistoryEntry['kind'][] = ['omitido', 'vivienda']

interface Context {
  scenario: Scenario
  records: readonly RunRecord[]
  measures: Measure[]
  /** Las mismas medidas en el año 0. */
  start: (measure: Measure) => number | null
}

/** Una página para leer las corridas: un solo archivo, sin conexión. */
export function renderReport(scenario: Scenario, records: readonly RunRecord[]): string {
  const initial = createInitialState(scenario, 0)
  const origin: RunRecord = { scenarioId: scenario.id, seed: 0, years: 0, summaries: [{ year: 0, factions: initial.factions.map((faction) => summarize(scenario, faction)) }], history: [], decisions: [] }
  const starts = finalMeasures([origin])
  const context: Context = {
    scenario,
    records,
    measures: finalMeasures(records),
    start: (measure) => starts.find((other) => isSame(other, measure))?.values[0] ?? null,
  }
  const years = records[0]?.years ?? 0
  const sections: [string, string, string][] = [
    ['vistazo', 'De un vistazo', glance(context)],
    ['familias', 'Familias de historias', families(context)],
    ['solas', 'Las que no se parecen a ninguna', loners(context)],
    ['unicas', 'Lo que pasó una sola vez', unique(context)],
    ['decisiones', 'Qué decidieron', choices(context)],
    ['corridas', 'Cada corrida por dentro', runs(context)],
  ]
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(scenario.name)}: ${records.length} corridas</title>
<style>${REPORT_STYLE}</style>
</head>
<body>
<main>
<header>
<h1>${escapeHtml(scenario.name)}</h1>
<p>${records.length === 1 ? 'Un mundo que empieza' : `${records.length} mundos que empiezan`} igual y ${records.length === 1 ? 'llega' : 'llegan'} al año ${years}.</p>
<nav aria-label="Secciones"><ul>${sections.map(([id, title]) => `<li><a href="#${id}">${title}</a></li>`).join('')}</ul></nav>
</header>
${sections.map(([id, title, body]) => `<section id="${id}">\n<h2>${title}</h2>\n${body}\n</section>`).join('\n')}
</main>
<div id="tip" aria-hidden="true"></div>
<script>${REPORT_SCRIPT}</script>
</body>
</html>
`
}

function isSame(a: Measure, b: Measure): boolean {
  return a.factionId === b.factionId && a.kind === b.kind && a.key === b.key && a.part === b.part
}

// — 1. De un vistazo —

function glance(context: Context): string {
  const { scenario, records, measures } = context
  const final = records.map((record) => record.summaries.at(-1)!)
  const empty = final.flatMap((summary) => summary.factions).filter((faction) => faction.population === 0).length
  const hungry = records.filter((record) => record.history.some((entry) => entry.kind === 'hambre')).length
  const rareIds = new Set(scenario.eventos.filter((event) => event.raro).map((event) => event.id))
  const withRare = records.filter((record) => record.history.some((entry) => entry.eventId !== undefined && rareIds.has(entry.eventId) && entry.kind === 'evento')).length
  const people = measures.filter((measure) => measure.kind === 'poblacion').flatMap((measure) => measure.values.filter((value) => value !== null))

  const cards = [
    ...scenario.rasgos.map((trait) => card(context, trait.nombre, (m) => m.kind === 'rasgo' && m.key === trait.id, 0, 100, trait.bajo, trait.alto)),
    ...scenario.recuerdos.flatMap((memory) =>
      memory.interpretaciones.map((part) => card(context, `${memory.pregunta} ${part.nombre}`, (m) => m.kind === 'recuerdo' && m.key === memory.id && m.part === part.id, 0, 100, 'Nadie lo cree', 'Todos lo creen')),
    ),
    ...(scenario.factions.length > 1 ? [card(context, 'Cómo miran a los otros', (m) => m.kind === 'vinculo', -100, 100, 'Los odian', 'Los quieren')] : []),
    card(context, 'Gente', (m) => m.kind === 'poblacion', 0, Math.max(10, ...people), 'Nadie', String(Math.max(10, ...people))),
  ]
  return `<div class="figures">
${figure(records.length, records.length === 1 ? 'corrida' : 'corridas')}
${figure(empty, empty === 1 ? 'comunidad desapareció' : 'comunidades desaparecieron')}
${figure(hungry, hungry === 1 ? 'corrida pasó hambre' : 'corridas pasaron hambre')}
${figure(withRare, withRare === 1 ? 'corrida tuvo un evento raro' : 'corridas tuvieron algún evento raro')}
</div>
<p>Así terminó cada comunidad. Cada barra cuenta corridas: cuanto más alta, más mundos terminaron ahí. El triángulo marca dónde empezó la historia.</p>
<div class="grid">${cards.join('\n')}</div>
${numbersTable(context)}`
}

function figure(value: number, label: string): string {
  return `<div><strong>${value}</strong>${label}</div>`
}

function card(context: Context, title: string, isIn: (measure: Measure) => boolean, min: number, max: number, low: string, high: string): string {
  const rows = context.measures.filter(isIn).map((measure) => {
    const faction = factionInfo(context.scenario, measure.factionId)
    const values = measure.values.filter((value) => value !== null)
    return `<figure><figcaption>${swatch(faction.color)}${escapeHtml(faction.name)}</figcaption>${histogram({ values, min, max, start: context.start(measure), color: faction.color, label: `${title}, ${faction.name}` })}</figure>`
  })
  return `<div class="card"><h3>${escapeHtml(title)}</h3>${rows.join('')}<div class="ends"><span>${escapeHtml(low)}</span><span>${escapeHtml(high)}</span></div></div>`
}

function numbersTable(context: Context): string {
  const rows = context.measures.map((measure) => {
    const values = measure.values.filter((value) => value !== null)
    const { low, middle, high } = values.length > 0 ? spreadOf(values) : { low: '–', middle: '–', high: '–' }
    const start = context.start(measure)
    return `<tr><th scope="row">${escapeHtml(measureName(context.scenario, measure))}</th><td>${escapeHtml(factionInfo(context.scenario, measure.factionId).name)}</td><td class="n">${start === null ? '–' : Math.round(start)}</td><td class="n">${middle}</td><td class="n">${low} a ${high}</td></tr>`
  })
  return `<details><summary>Ver los números en una tabla</summary><div class="scroll"><table><thead><tr><th scope="col">Qué</th><th scope="col">Comunidad</th><th scope="col" class="n">Año 0</th><th scope="col" class="n">Final, la del medio</th><th scope="col" class="n">8 de cada 10 entre</th></tr></thead><tbody>${rows.join('')}</tbody></table></div></details>`
}

// — 2 y 3. Parecidos —

function families(context: Context): string {
  const { records } = context
  const { groups } = groupRuns(records)
  const intro = '<p>Dos corridas se parecen cuando sus comunidades terminan con un carácter y una memoria cercanos. Los bordes entre grupos son difusos: sirven para empezar a leer. Todavía no tienen nombre.</p>'
  if (groups.length === 0) return `${intro}<p>Con tan pocas corridas no se forma ningún grupo.</p>`
  const cards = groups.map((members, i) => {
    const typical = typicalOf(records, members)
    return `<div class="card"><h3>Grupo ${i + 1}: ${members.length} corridas</h3>
<p class="small">Frente a la media del lote:</p>
${differences(context, members)}
<p>Para conocerlo: ${runLink(records[typical])}</p>
<details class="small"><summary>Todas las del grupo</summary><p class="seeds">${members.map((run) => runLink(records[run])).join(' ')}</p></details></div>`
  })
  return `${intro}<div class="grid">${cards.join('\n')}</div>`
}

function loners(context: Context): string {
  const { records } = context
  const alone = groupRuns(records).loners
  if (alone.length === 0) return '<p>Esta vez, ninguna: todas tienen otras cerca.</p>'
  return `<p>Terminaron lejos de todas las demás. Suelen ser las primeras que conviene leer.</p><div class="grid">${alone
    .map((run) => `<div class="card"><h3>${runLink(records[run])}</h3><p class="small">Frente a la media del lote:</p>${differences(context, [run])}</div>`)
    .join('\n')}</div>`
}

/** Las medidas donde estas corridas más se apartan de la media del lote. */
function differences(context: Context, members: readonly number[]): string {
  const ranked = context.measures
    .map((measure) => {
      const known = measure.values.filter((value) => value !== null)
      const inside = members.map((run) => measure.values[run]).filter((value) => value !== null)
      if (known.length === 0 || inside.length === 0) return { measure, here: 0, all: 0, weight: 0 }
      const here = mean(inside)
      const all = mean(known)
      const range = Math.max(...known) - Math.min(...known)
      return { measure, here, all, weight: range === 0 ? 0 : Math.abs(here - all) / range }
    })
    .filter(({ here, all }) => Math.round(here) !== Math.round(all))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, TRAITS_PER_GROUP)
  if (ranked.length === 0) return '<p class="small">Nada se aparta de la media.</p>'
  return `<ul class="plain small">${ranked
    .map(({ measure, here, all }) => {
      const faction = factionInfo(context.scenario, measure.factionId)
      return `<li><span class="who">${swatch(faction.color)}${escapeHtml(faction.name)}</span>${here > all ? 'Más' : 'Menos'}: ${escapeHtml(measureName(context.scenario, measure))} <span class="soft">(${Math.round(here)}; la media es ${Math.round(all)})</span></li>`
    })
    .join('')}</ul>`
}

function mean(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0) / values.length
}

// — 4. Lo raro y lo único —

function unique(context: Context): string {
  const { scenario, records } = context
  const seen = new Map<string, { event: EventDef; entries: { record: RunRecord; entry: HistoryEntry }[] }>()
  for (const record of records) {
    for (const entry of record.history) {
      const event = entry.kind === 'evento' ? scenario.eventos.find((candidate) => candidate.id === entry.eventId) : undefined
      if (!event) continue
      const key = `${event.id}/${entry.optionId}`
      if (!seen.has(key)) seen.set(key, { event, entries: [] })
      seen.get(key)!.entries.push({ record, entry })
    }
  }
  const all = [...seen.values()]
  const once = all.filter(({ event, entries }) => !event.raro && entries.length === 1)
  const item = ({ record, entry }: { record: RunRecord; entry: HistoryEntry }) =>
    `<li>${escapeHtml(entry.text)} <span class="soft">${escapeHtml(factionInfo(scenario, entry.factionId).name)}, año ${yearOf(entry.month)}.</span> ${runLink(record)}</li>`

  const rare = scenario.eventos
    .filter((event) => event.raro)
    .map((event) => {
      const entries = all.filter((group) => group.event === event).flatMap((group) => group.entries)
      const worlds = new Set(entries.map(({ record }) => record.seed)).size
      return `<h3>${escapeHtml(eventTitle(event))}</h3><p class="soft small">${worlds === 0 ? 'No apareció en ninguna corrida.' : `Apareció en ${worlds} de ${records.length}.`}</p>${entries.length === 0 ? '' : `<details${entries.length <= 6 ? ' open' : ''}><summary class="small">Qué hicieron</summary><ul class="plain">${entries.map(item).join('')}</ul></details>`}`
    })
  return `${once.length === 0 ? '<p>Ninguna decisión común se tomó una sola vez.</p>' : `<p>Decisiones que se tomaron una única vez en todas las corridas:</p><ul class="plain">${once.flatMap((group) => group.entries.map(item)).join('')}</ul>`}
${rare.length === 0 ? '' : `<p>Y los eventos raros, con la semilla para volver a ese mundo:</p>${rare.join('\n')}`}`
}

// — 5. Decisiones —

function choices(context: Context): string {
  const { scenario, records } = context
  const entries = records.flatMap((record) => record.history.filter((entry) => entry.kind === 'evento'))
  const times = (count: number) => (count === 1 ? '1 vez' : `${count} veces`)
  const blocks = scenario.eventos.map((event) => {
    const own = entries.filter((entry) => entry.eventId === event.id)
    const head = `<h3>${escapeHtml(eventTitle(event))}</h3><p class="soft small">${own.length === 0 ? 'No pasó nunca.' : `Pasó ${times(own.length)}.`}${event.opciones.length === 1 ? ' No había nada que decidir.' : ''}</p>`
    if (event.opciones.length === 1 || own.length === 0) return `<div class="card">${head}</div>`
    const rows = event.opciones.map((option) => {
      const bars = scenario.factions.map((faction) => {
        const here = own.filter((entry) => entry.factionId === faction.id)
        const chosen = here.filter((entry) => entry.optionId === option.id).length
        const share = here.length === 0 ? 0 : Math.round((100 * chosen) / here.length)
        return `<div class="bar" data-tip="${escapeHtml(`${faction.name}: ${chosen} de ${here.length}`)}"><span><i style="width:${share}%;background:${escapeHtml(faction.color)}"></i></span><span>${share} % (${chosen})</span></div>`
      })
      return `<div class="choice"><span>${escapeHtml(plainText(option.texto))}</span><div>${bars.join('')}</div></div>`
    })
    return `<div class="card">${head}${rows.join('')}</div>`
  })
  return `<p>Cada vez que pasó, qué eligió cada comunidad. Entre paréntesis, cuántas veces.</p>
<div class="legend">${scenario.factions.map((faction) => `<span class="who">${swatch(faction.color)}${escapeHtml(faction.name)}</span>`).join('')}</div>
<div style="display:grid;gap:12px">${blocks.join('\n')}</div>`
}

/** La primera frase del evento alcanza para reconocerlo. */
function eventTitle(event: EventDef): string {
  return plainText(event.texto).match(/^.*?[.!?](?=\s|$)/)?.[0] ?? plainText(event.texto)
}

/** Fuera de una corrida no hay a quién nombrar: los huecos quedan como puntos suspensivos. */
function plainText(template: string): string {
  return template.replace(/\{[^{}]*\}/g, '…')
}

// — 6. Corridas —

function runs({ scenario, records }: Context): string {
  const cols = scenario.factions.length
  const items = records.map((record) => {
    const final = record.summaries.at(-1)!
    const endings = scenario.factions.map((faction) => {
      const summary = final.factions.find((candidate) => candidate.id === faction.id)!
      const { recurso, viviendas, grupo: { uno, varios } } = scenario.vocabulario
      const text = summary.population === 0 ? 'no quedó nadie' : `${summary.population} ${summary.population === 1 ? 'persona' : 'personas'}, ${summary.groups} ${summary.groups === 1 ? uno : varios}. ${viviendas}: ${summary.houses}. ${recurso}: ${Math.floor(summary.food)}.`
      return `<span class="who">${swatch(faction.color)}${escapeHtml(`${faction.name}: ${text}`)}</span>`
    })
    const byYear = new Map<number, HistoryEntry[]>()
    for (const entry of record.history) {
      if (HIDDEN_KINDS.includes(entry.kind)) continue
      const year = yearOf(entry.month)
      byYear.set(year, [...(byYear.get(year) ?? []), entry])
    }
    const life = [...byYear].map(([year, entries]) => {
      const cells = scenario.factions.map((faction) => `<div>${entries.filter((entry) => entry.factionId === faction.id).map((entry) => `<p${entry.kind === 'evento' ? '' : ' class="quiet"'}>${swatch(faction.color)}${escapeHtml(entry.text)}</p>`).join('')}</div>`)
      return `<div class="year"><span>Año ${year}</span>${cells.join('')}</div>`
    })
    const heads = `<div class="year heads"><span></span>${scenario.factions.map((faction) => `<div class="who">${swatch(faction.color)}${escapeHtml(faction.name)}</div>`).join('')}</div>`
    return `<details class="run" id="corrida-${record.seed}"><summary><strong>Semilla ${record.seed}</strong>${endings.join('')}</summary><div class="life" style="--cols:${cols}">${heads}${life.join('')}</div></details>`
  })
  return `<p>Se abre con un clic. En letra chica va lo que pasa solo: quién conduce, qué ${escapeHtml(scenario.vocabulario.grupo.varios)} se dividen, cuándo cambia la generación.</p>\n${items.join('\n')}`
}

// — Piezas —

function factionInfo(scenario: Scenario, id: string): { name: string; color: string } {
  return scenario.factions.find((faction) => faction.id === id) ?? { name: id, color: 'currentColor' }
}

function measureName(scenario: Scenario, measure: Measure): string {
  if (measure.kind === 'rasgo') return scenario.rasgos.find((trait) => trait.id === measure.key)?.nombre ?? measure.key
  if (measure.kind === 'vinculo') return 'Cómo miran a los otros'
  if (measure.kind === 'poblacion') return 'Gente'
  const memory = scenario.recuerdos.find((candidate) => candidate.id === measure.key)
  return `${memory?.pregunta ?? measure.key} ${memory?.interpretaciones.find((part) => part.id === measure.part)?.nombre ?? measure.part}`
}

function swatch(color: string): string {
  return `<span class="swatch" style="background:${escapeHtml(color)}"></span>`
}

function runLink(record: RunRecord): string {
  return `<a href="#corrida-${record.seed}">Semilla ${record.seed}</a>`
}
