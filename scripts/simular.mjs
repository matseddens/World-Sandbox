import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { renderReport } from '../src/batch/report.ts'
import { outputNames, parseScript, runOne } from '../src/batch/run.ts'
import { loadScenario } from '../src/scenarios/index.ts'

// Corre muchos mundos y deja un informe para leer:
//   npm run simular -- --corridas 100 --hasta 50
//   npm run simular -- --semilla 7 --corridas 1 --respuestas respuestas.json

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

function positive(name, value) {
  if (!/^[1-9]\d{0,8}$/.test(value)) throw new Error(`--${name} tiene que ser un número entero mayor que 0, no "${value}".`)
  return Number(value)
}

function readScript(scenario, path) {
  let text
  try {
    text = readFileSync(path, 'utf8')
  } catch {
    throw new Error(`No se pudo leer el archivo de respuestas "${path}".`)
  }
  try {
    return parseScript(scenario, JSON.parse(text))
  } catch (error) {
    throw new Error(`${path}: ${error instanceof SyntaxError ? 'no es un JSON válido.' : error.message}`)
  }
}

function readOptions() {
  const string = { type: 'string' }
  let values
  try {
    values = parseArgs({ options: { escenario: string, corridas: string, hasta: string, semilla: string, respuestas: string } }).values
  } catch {
    throw new Error('Opción desconocida o sin valor. Hay: --escenario, --corridas, --hasta, --semilla, --respuestas.')
  }
  const scenario = loadScenario(values.escenario ?? 'isla-del-muro')
  return {
    scenario,
    count: positive('corridas', values.corridas ?? '100'),
    years: positive('hasta', values.hasta ?? String(scenario.duracion)),
    first: positive('semilla', values.semilla ?? '1'),
    script: values.respuestas === undefined ? undefined : readScript(scenario, values.respuestas),
  }
}

try {
  const { scenario, count, years, first, script } = readOptions()
  const names = outputNames(scenario.id, { count, first, scripted: script !== undefined })
  const folder = join(root, 'corridas', names.folder)
  mkdirSync(folder, { recursive: true })

  const started = performance.now()
  const records = []
  for (let seed = first; seed < first + count; seed++) {
    const record = runOne(scenario, seed, years, script)
    writeFileSync(join(folder, `${seed}.json`), `${JSON.stringify(record)}\n`)
    records.push(record)
  }
  const report = join(folder, names.report)
  writeFileSync(report, renderReport(scenario, records))

  console.log(`${count} ${count === 1 ? 'corrida' : 'corridas'} de ${years} años en ${((performance.now() - started) / 1000).toFixed(1)} segundos.`)
  for (const event of scenario.eventos.filter((candidate) => candidate.raro)) {
    const worlds = records.filter((record) => record.history.some((entry) => entry.kind === 'evento' && entry.eventId === event.id)).length
    console.log(`  ${event.id}: en el ${Math.round((100 * worlds) / count)} % de las corridas`)
  }
  console.log(`Informe: ${relative(process.cwd(), report)}`)
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
