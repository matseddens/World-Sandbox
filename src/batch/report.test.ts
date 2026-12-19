import { describe, expect, it } from 'vitest'
import { fixtureScenario } from '../simulation/fixture.ts'
import { renderReport } from './report.ts'
import { runOne } from './run.ts'

const option = (id: string, relato: string, efectos: unknown[] = []) => ({ id, texto: `Opción ${id}.`, relato, efectos })
const scenario = fixtureScenario((raw) =>
  Object.assign(raw, {
    name: 'El <b>puente</b> & el río',
    sorteo: { comun: 0.1, raro: 0.002 },
    eventos: [
      { id: 'lluvia', toca: 'comunidad', peso: 1, pausa: 12, texto: 'Llueve.', opciones: [option('si', 'Llovió <b>&.', [{ programar: 'eco', 'en-meses': [2, 4] }]), option('no', 'No llovió.')] },
      { id: 'eco', toca: 'comunidad', cuando: { dato: 'meses-desde-el-inicio', menor: 0 }, peso: 0, pausa: 0, texto: 'Eco.', opciones: [option('x', 'Nunca pasa.')] },
      { id: 'cometa', toca: 'comunidad', peso: 1, pausa: 12, raro: true, texto: 'Un cometa.', opciones: [option('mirar', 'Miraron el cometa.')] },
    ],
  }),
)
const records = Array.from({ length: 12 }, (_, i) => runOne(scenario, i + 1, 20))
const html = renderReport(scenario, records)

describe('renderReport', () => {
  it('tiene las seis secciones', () => {
    for (const title of ['De un vistazo', 'Familias de historias', 'Las que no se parecen a ninguna', 'Lo que pasó una sola vez', 'Qué decidieron', 'Cada corrida por dentro']) {
      expect(html).toContain(`>${title}</h2>`)
    }
  })

  it('usa los nombres del escenario', () => {
    for (const word of ['Avaricia', 'Reparten', 'Guardan', 'Firmeza', '¿Por qué se cayó el puente?', 'Mala suerte', 'Norte', 'Sur']) expect(html).toContain(word)
  })

  it('escapa los textos', () => {
    expect(html).toContain('El &lt;b&gt;puente&lt;/b&gt; &amp; el río')
    expect(html).toContain('Llovió &lt;b&gt;&amp;.')
    expect(html).not.toContain('<b>')
  })

  it('cada corrida tiene su semilla y su línea de tiempo, sin omitidos', () => {
    expect(records.some((record) => record.history.some((entry) => entry.kind === 'omitido'))).toBe(true)
    for (const { seed } of records) expect(html).toContain(`id="corrida-${seed}"`)
    expect(html).toContain('No llovió.')
    expect(html).not.toContain('omitido')
    expect(html).not.toContain('Nunca pasa.')
  })

  it('dice con cuántas viviendas y reservas terminó cada comunidad, con los nombres del escenario', () => {
    const { food, houses } = records[0].summaries.at(-1)!.factions[0]
    const { recurso, viviendas } = scenario.vocabulario
    expect(html).toContain(`${viviendas}: ${houses}. ${recurso}: ${Math.floor(food)}.`)
  })

  it('los eventos raros llevan a su mundo', () => {
    const seed = records.find((record) => record.history.some((entry) => entry.eventId === 'cometa'))!.seed
    expect(html).toMatch(new RegExp(`Miraron el cometa[\\s\\S]*href="#corrida-${seed}"`))
  })

  it('no carga nada de internet', () => {
    expect(html).not.toMatch(/https?:|src=|@import|<link/)
  })

  it('funciona con una sola corrida y con una comunidad vacía', () => {
    const doomed = fixtureScenario((raw) => {
      raw.factions[0].start.food = 0
      raw.rules.harvest = raw.rules.harvest.map(() => 0)
      raw.rules.starvation = 1
    })
    const page = renderReport(doomed, [runOne(doomed, 1, 5)])
    expect(page).toContain('id="corrida-1"')
    expect(page).not.toMatch(/NaN|undefined|Infinity/)
    expect(html).not.toMatch(/NaN|undefined|Infinity/)
  })
})
