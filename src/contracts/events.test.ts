import { describe, expect, it } from 'vitest'
import { depositEvents, rawFixture, type RawFixture } from '../simulation/fixture.ts'
import { parseDatum } from './events.ts'
import { validateScenario } from './scenario.ts'

type Raw = any

function errorsOf(change: (event: Raw, raw: RawFixture & { eventos: Raw[] }) => void): string[] {
  const raw = { ...rawFixture(), eventos: depositEvents() as Raw[] }
  change(raw.eventos[0], raw)
  const result = validateScenario(raw)
  return result.ok ? [] : result.errors
}

describe('formato de los eventos', () => {
  it('acepta el ejemplo del diseño', () => {
    expect(errorsOf(() => {})).toEqual([])
  })

  it('acepta todos los efectos y las condiciones anidadas', () => {
    expect(
      errorsOf((event) => {
        event.toca = 'par'
        event.cuando = {
          alguna: [{ ninguna: [{ dato: 'otro.marca.deudor', es: true }] }, { dato: 'comunidad.prioridad', es: 'alimento' }, { dato: 'grupo.secreto', es: 'cortaron-la-soga' }],
        }
        event.opciones[0].efectos = [
          { rasgo: 'avaricia', de: 'lider', cambia: -3 },
          { recuerdo: 'puente', hacia: 'suerte', de: 'comunidad', cambia: 10 },
          { vinculo: 'otras-comunidades', de: 'otro', cambia: 4 },
          { 'meses-de-comida': -1 },
          { viviendas: 1 },
          { poblacion: -0.1, de: 'comunidad' },
          { 'pasar-reserva': 1, de: 'otro' },
          { marca: 'deudor', de: 'otro' },
          { marca: 'deudor', de: 'otro', quitar: true },
          { secreto: 'cortaron-la-soga', de: 'grupo' },
          { revelar: 'otro' },
          { irse: 'otro' },
          { deponer: true },
        ]
      }),
    ).toEqual([])
  })

  const cases: [string, (event: Raw, raw: RawFixture & { eventos: Raw[] }) => void, string][] = [
    ['un dato que no existe', (e) => (e.cuando = { dato: 'comunidad.oro', mayor: 1 }), 'eventos.0.cuando.dato: no existe el dato "comunidad.oro"'],
    ['un dato anidado que no existe', (e) => (e.cuando.todas[1].dato = 'clima'), 'eventos.0.cuando.todas.1.dato: no existe el dato "clima"'],
    ['un rasgo sin declarar en un dato', (e) => (e.cuando = { dato: 'lider.rasgo.magia', mayor: 1 }), 'eventos.0.cuando.dato: rasgo sin declarar "magia"'],
    ['un recuerdo sin declarar', (e) => (e.cuando = { dato: 'grupo.recuerdo.nada.suerte', mayor: 1 }), 'recuerdo sin declarar "nada"'],
    ['una interpretación sin declarar', (e) => (e.cuando = { dato: 'grupo.recuerdo.puente.nada', mayor: 1 }), 'interpretación sin declarar "nada"'],
    ['un secreto sin declarar', (e) => (e.cuando = { dato: 'grupo.secreto', es: 'nada' }), 'eventos.0.cuando.es: secreto sin declarar "nada"'],
    ['preguntar por un evento que no existe', (e) => (e.cuando = { dato: 'comunidad.ocurrio.nada', es: true }), 'evento sin declarar "nada"'],
    ['preguntar por una marca que nadie pone', (e) => (e.cuando = { dato: 'grupo.marca.nada', es: true }), 'ningún evento pone la marca "nada"'],
    ['una comparación vacía', (e) => (e.cuando = { dato: 'mes' }), 'eventos.0.cuando: falta comparar con "mayor" o "menor"'],
    ['comparar un número con es', (e) => (e.cuando = { dato: 'mes', es: 'tres' }), 'eventos.0.cuando: falta comparar con "mayor" o "menor"'],
    ['comparar una marca con mayor', (e) => (e.cuando = { dato: 'comunidad.prioridad', mayor: 3 }), 'eventos.0.cuando: falta comparar con "es"'],
    ['una condición desconocida', (e) => (e.cuando = { todos: [] }), 'eventos.0.cuando: condición desconocida "todos"'],
    ['un rasgo sin declarar en un efecto', (e) => (e.opciones[1].efectos[1].rasgo = 'magia'), 'eventos.0.opciones.1.efectos.1.rasgo: rasgo sin declarar "magia"'],
    ['un rasgo sin declarar en las afinidades', (e) => (e.opciones[0].afines.magia = 1), 'eventos.0.opciones.0.afines.magia: rasgo sin declarar "magia"'],
    ['programar un evento que no existe', (e) => (e.opciones[0].efectos[2].programar = 'nada'), 'eventos.0.opciones.0.efectos.2.programar: evento sin declarar "nada"'],
    ['programar un evento que toca a más de lo que hay', (_, raw) => (raw.eventos[1].toca = 'par'), 'efectos.2.programar: "deuda-de-honor" toca a un par'],
    ['grupo en un evento de la comunidad', (e) => ((e.toca = 'comunidad'), delete e.cuando), 'eventos.0.opciones.1.efectos.0.irse: "grupo" no existe en un evento que toca a la comunidad'],
    ['preguntar por el grupo en un evento de la comunidad', (e) => (e.toca = 'comunidad'), 'eventos.0.cuando.todas.0.dato: "grupo" no existe en un evento que toca a la comunidad'],
    ['otro fuera de un par', (e) => (e.opciones[1].efectos[1].de = 'otro'), 'eventos.0.opciones.1.efectos.1.de: "otro" no existe en un evento que toca a un grupo'],
    ['un vínculo que sale de grupo sin decirlo', (e) => Object.assign(e, { toca: 'comunidad', cuando: undefined, texto: 'x' }), 'eventos.0.opciones.0.efectos.1.de: "grupo" no existe'],
    ['un efecto desconocido', (e) => (e.opciones[0].efectos = [{ volar: 3 }]), 'eventos.0.opciones.0.efectos.0: efecto desconocido "volar"'],
    ['un efecto con dos claves', (e) => (e.opciones[0].efectos = [{ viviendas: 3, deponer: true }]), 'eventos.0.opciones.0.efectos.0: un efecto hace una sola cosa, y este tiene "viviendas" y "deponer"'],
    ['un efecto al que le falta un dato', (e) => delete e.opciones[1].efectos[1].cambia, 'eventos.0.opciones.1.efectos.1.cambia'],
    ['en-meses al revés', (e) => (e.opciones[0].efectos[2]['en-meses'] = [60, 12]), 'eventos.0.opciones.0.efectos.2.en-meses: el primer mes tiene que ser el menor'],
    ['un hueco desconocido', (e) => (e.texto = 'Los {grupos}'), 'eventos.0.texto: hueco desconocido {grupos}'],
    ['un hueco que ese evento no tiene', (e) => (e.opciones[0].relato = 'Con {otro}'), 'eventos.0.opciones.0.relato: hueco desconocido {otro}'],
    ['un evento repetido', (_, raw) => (raw.eventos[1].id = raw.eventos[0].id), 'eventos.1.id: repetido "deposito-descubierto"'],
    ['una opción repetida', (e) => (e.opciones[1].id = e.opciones[0].id), 'eventos.0.opciones.1.id: repetido "perdonar"'],
    ['un evento sin opciones', (e) => (e.opciones = []), 'eventos.0.opciones'],
    ['un peso que depende de un rasgo sin declarar', (e) => (e.pesoPor = { rasgo: 'magia', en0: 1, en100: 2 }), 'eventos.0.pesoPor.rasgo: rasgo sin declarar "magia"'],
  ]
  it.each(cases)('rechaza %s', (_, change, message) => {
    expect(errorsOf(change).join('\n')).toContain(message)
  })
})

describe('parseDatum', () => {
  it('separa a quién se le pregunta y qué', () => {
    expect(parseDatum('año')).toEqual({ subject: 'mundo', field: 'año' })
    expect(parseDatum('comunidad.meses-de-comida')).toEqual({ subject: 'comunidad', field: 'meses-de-comida' })
    expect(parseDatum('grupo.recuerdo.puente.suerte')).toEqual({ subject: 'grupo', field: 'recuerdo', key: 'puente', part: 'suerte' })
    expect(parseDatum('otro.vinculo.lider')).toEqual({ subject: 'otro', field: 'vinculo', key: 'lider' })
  })

  it('devuelve null si no es un dato', () => {
    for (const path of ['', 'comunidad', 'comunidad.rasgo', 'lider.vinculo.otro', 'mes.1', 'grupo.vinculo.nadie', 'comunidad.poblacion.x', 'otro.vinculo.otro']) {
      expect(parseDatum(path)).toBeNull()
    }
  })
})
