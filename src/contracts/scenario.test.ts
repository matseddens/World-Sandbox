import { describe, expect, it } from 'vitest'
import { rawFixture, type RawFixture } from '../simulation/fixture.ts'
import { SCENARIO_SCHEMA_VERSION, validateScenario } from './scenario.ts'

function expectRejected(input: unknown, ...fragments: string[]) {
  const result = validateScenario(input)
  expect(result.ok).toBe(false)
  if (!result.ok) for (const fragment of fragments) expect(result.errors.join('\n')).toContain(fragment)
}

/** Rompe una copia de la muestra y comprueba el motivo del rechazo. */
function rejects(change: (raw: RawFixture) => void, ...fragments: string[]) {
  const raw = rawFixture()
  change(raw)
  expectRejected(raw, ...fragments)
}

describe('validateScenario', () => {
  it('acepta la muestra', () => {
    const result = validateScenario(rawFixture())
    if (!result.ok) throw new Error(result.errors.join('\n'))
    expect(result.value.schemaVersion).toBe(SCENARIO_SCHEMA_VERSION)
    expect(result.value.factions.map((faction) => faction.id)).toEqual(['norte', 'sur'])
  })

  it('rechaza algo que no es un objeto', () => {
    expectRejected('isla', 'objeto JSON')
  })

  it('rechaza otra versión del formato', () => {
    rejects((raw) => (raw.schemaVersion = 1), 'schemaVersion')
  })

  it('rechaza una facción que desembarca en un lugar que no existe', () => {
    rejects((raw) => (raw.factions[1].landingId = 'nada'), 'factions.1.landingId', '"nada", que no es un desembarco')
  })

  it('rechaza dos facciones en el mismo desembarco', () => {
    rejects((raw) => (raw.factions[1].landingId = raw.factions[0].landingId), 'comparten el desembarco')
  })

  it('rechaza IDs de facción repetidos', () => {
    rejects((raw) => (raw.factions[1].id = raw.factions[0].id), 'Facción repetida')
  })

  it('rechaza una cosecha que no tiene doce meses', () => {
    rejects((raw) => (raw.rules.harvest = raw.rules.harvest.slice(0, 11)), 'rules.harvest')
  })

  it('rechaza un mapa roto y lo señala como parte del escenario', () => {
    rejects((raw) => raw.map.regions[0].neighbors.push('atlantida'), 'map: ')
  })
})

describe('validación de las comunidades', () => {
  it('rechaza un grupo al que le falta un rasgo', () => {
    rejects((raw) => delete raw.factions[0].grupos[2].rasgos.firmeza, 'factions.0.grupos.2.rasgos.firmeza: falta')
  })

  it('rechaza un rasgo sin declarar en un grupo', () => {
    rejects((raw) => (raw.factions[0].grupos[0].rasgos.magia = 3), 'factions.0.grupos.0.rasgos.magia: rasgo sin declarar')
  })

  it('rechaza un recuerdo que no suma 100', () => {
    rejects((raw) => (raw.factions[0].grupos[0].recuerdos.puente.suerte = 5), 'factions.0.grupos.0.recuerdos.puente: suma 85 y debe sumar 100')
  })

  it('rechaza una interpretación que falta', () => {
    rejects((raw) => (raw.factions[0].grupos[0].recuerdos.puente = { descuido: 50, sabotaje: 50 }), 'recuerdos.puente.suerte: falta')
  })

  it('rechaza una conexión a un rasgo sin declarar', () => {
    rejects((raw) => (raw.conexiones[0].rasgo = 'magia'), 'conexiones.0.rasgo: rasgo sin declarar "magia"')
  })

  it('rechaza una palanca desconocida', () => {
    rejects((raw) => (raw.conexiones[0].palanca = 'volar'), 'conexiones.0.palanca')
  })

  it('rechaza un secreto sin declarar', () => {
    rejects((raw) => Object.assign(raw.factions[0].grupos[0], { secreto: 'nada' }), 'grupos.0.secreto: secreto sin declarar "nada"')
  })

  it('rechaza un ID de grupo repetido en otra comunidad', () => {
    rejects((raw) => (raw.factions[1].grupos[0].id = 'rio'), 'factions.1.grupos.0.id: repetido "rio"')
  })

  it('rechaza un grupo con el ID de una comunidad', () => {
    rejects((raw) => (raw.factions[1].grupos[0].id = 'norte'), 'factions.1.grupos.0.id: repetido "norte"')
  })

  it('rechaza un vínculo con alguien que no existe', () => {
    rejects((raw) => Object.assign(raw.factions[0].grupos[0], { vinculos: { nadie: 3 } }), 'vinculos.nadie: no es un grupo de su comunidad ni otra comunidad')
  })

  it('rechaza un texto con un hueco desconocido', () => {
    rejects((raw) => (raw.vocabulario.textos.vacia = '{comunida} queda vacía.'), 'vocabulario.textos.vacia: hueco desconocido {comunida}')
  })

  it('rechaza un rasgo sin declarar en el líder o en la política', () => {
    rejects((raw) => raw.lider.rasgos.push('magia'), 'lider.rasgos.1: rasgo sin declarar "magia"')
    rejects((raw) => (raw.politica.construccion.magia = 1), 'politica.construccion.magia: rasgo sin declarar')
  })

  it('rechaza una edad inicial al revés', () => {
    rejects((raw) => (raw.lider.edadInicial = [50, 30]), 'lider.edadInicial: la primera edad tiene que ser la menor')
  })

  it('rechaza una clave mal escrita', () => {
    rejects((raw) => Object.assign(raw.rasgos[0], { repozo: 3 }), 'rasgos.0', 'repozo')
  })

  it('nombra el archivo de donde salió cada parte', () => {
    const raw = rawFixture()
    delete raw.factions[0].grupos[2].rasgos.firmeza
    const result = validateScenario(raw, { 'factions.*.grupos': 'familias.json' })
    expect(result).toMatchObject({ ok: false, errors: ['familias.json › factions.0.grupos.2.rasgos.firmeza: falta'] })
  })
})
