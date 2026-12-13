import { validateScenario, type Scenario } from '../contracts/scenario.ts'

/**
 * Escenario neutro para probar el motor: dos comunidades a los lados de un
 * puente caído. No es una historia del juego.
 */
export function rawFixture() {
  const group = (id: string, nombre: string, avaricia: number, firmeza: number, extra: Record<string, unknown> = {}) => ({
    id,
    nombre,
    miembros: 8,
    rasgos: { avaricia, firmeza } as Record<string, number>,
    recuerdos: { puente: { descuido: 50, sabotaje: 30, suerte: 20 } } as Record<string, Record<string, number>>,
    ...extra,
  })
  return {
    schemaVersion: 2,
    id: 'puente',
    name: 'El puente caído',
    duracion: 30,
    map: {
      schemaVersion: 1,
      id: 'valle',
      name: 'Valle',
      regions: [
        { id: 'arriba', name: 'Arriba', polygon: [{ x: 0, z: 0 }, { x: 4, z: 0 }, { x: 4, z: 4 }, { x: 0, z: 4 }], neighbors: ['abajo'] },
        { id: 'abajo', name: 'Abajo', polygon: [{ x: 0, z: 4 }, { x: 4, z: 4 }, { x: 4, z: 8 }, { x: 0, z: 8 }], neighbors: ['arriba'] },
      ],
      walls: [],
      landmarks: [
        { id: 'llegada-norte', kind: 'landing', name: 'el molino', regionId: 'arriba', position: { x: 2, z: 2 } },
        { id: 'llegada-sur', kind: 'landing', name: 'la posta', regionId: 'abajo', position: { x: 2, z: 6 } },
      ],
    },
    vocabulario: {
      grupo: { uno: 'clan', varios: 'clanes' },
      recurso: 'Grano',
      viviendas: 'Chozas',
      textos: {
        llegada: '{comunidad} llega a {lugar}.',
        vivienda: '{comunidad} levanta una choza. Ya son {cantidad}.',
        hambre: '{comunidad} no tiene qué comer. Muertes: {muertes}.',
        division: 'De los {grupo} salen los {otro}.',
        extincion: 'No queda nadie de los {grupo}.',
        vacia: '{comunidad} queda vacía.',
        asume: '{lider} ({grupo}) conduce {comunidad}.',
        muere: 'Muere {lider} a los {edad}.',
        depuesto: '{comunidad} deja de seguir a {lider}.',
        relevo: 'Cambia la generación en {comunidad}.',
      } as Record<string, string>,
    },
    rasgos: [
      { id: 'avaricia', nombre: 'Avaricia', bajo: 'Reparten', alto: 'Guardan', reposo: 50, desgaste: 0.1 },
      { id: 'firmeza', nombre: 'Firmeza', bajo: 'Ceden', alto: 'No ceden', reposo: 50, desgaste: 0.1 },
    ],
    recuerdos: [
      {
        id: 'puente',
        pregunta: '¿Por qué se cayó el puente?',
        interpretaciones: [
          { id: 'descuido', nombre: 'Descuido' },
          { id: 'sabotaje', nombre: 'Sabotaje' },
          { id: 'suerte', nombre: 'Mala suerte' },
        ],
        desgaste: 0.5,
      },
    ],
    conexiones: [{ rasgo: 'avaricia', palanca: 'desvio', en0: 0, en100: 0.3 }],
    grupos: { dividirCon: 14, vinculoHermano: 50, vinculoInicial: 10 },
    lider: {
      rasgos: ['firmeza'],
      edadInicial: [30, 40] as [number, number],
      mortalidad: [{ desde: 0, anual: 0 }, { desde: 60, anual: 0.3 }],
      apoyoMinimo: -10,
      mesesSinApoyo: 6,
    },
    relevo: { cadaAños: 10, acercamiento: 0.3, azar: 2, desgasteVinculos: 0.2, reavivadoAños: 3 },
    politica: { pesoLider: 0.6, azar: 0.3, reservaComoda: 4, construccion: { firmeza: 0.2 } as Record<string, number> },
    eventos: [] as unknown[],
    sorteo: { comun: 0.3, raro: 0.01 },
    secretos: [{ id: 'cortaron-la-soga', texto: 'Cortaron la soga.' }],
    factions: [
      {
        id: 'norte',
        name: 'Norte',
        landingId: 'llegada-norte',
        color: '#aa5533',
        start: { food: 72, houses: 5 },
        nombresGrupos: ['Ladera', 'Cumbre'],
        nombresLider: ['Ana', 'Beto', 'Ciro'],
        grupos: [group('rio', 'Río', 0, 60), group('loma', 'Loma', 100, 40, { secreto: 'cortaron-la-soga' }), group('vado', 'Vado', 50, 50)],
      },
      {
        id: 'sur',
        name: 'Sur',
        landingId: 'llegada-sur',
        color: '#3355aa',
        start: { food: 72, houses: 5 },
        nombresGrupos: ['Orilla', 'Playa'],
        nombresLider: ['Dina', 'Elio', 'Fede'],
        grupos: [group('cerro', 'Cerro', 30, 70, { vinculos: { norte: -20 } }), group('pinar', 'Pinar', 60, 30), group('cala', 'Cala', 40, 50)],
      },
    ],
    rules: {
      foodPerPerson: 1,
      foodPerWorker: 1.2,
      harvest: [0.4, 0.5, 0.7, 0.9, 1.1, 1.3, 1.5, 1.5, 1.3, 1.1, 0.9, 0.8],
      harvestNoise: 0.15,
      peoplePerHouse: 6,
      houseCost: 24,
      builderShare: 0.1,
      builderSharePriority: 0.25,
      buildWhenFull: 0.85,
      reserveMonths: 2,
      storageMonths: 8,
      birthsPerYear: 0.045,
      deathsPerYear: 0.02,
      starvation: 0.25,
    },
  }
}

/** El ejemplo del diseño: aparece comida escondida y hay que decidir. */
export function depositEvents() {
  return [
    {
      id: 'deposito-descubierto',
      toca: 'grupo',
      cuando: {
        todas: [
          { dato: 'grupo.reserva', mayor: 20 },
          { dato: 'comunidad.meses-de-comida', menor: 2 },
        ],
      },
      peso: 4,
      pausa: 36,
      texto: 'Encontraron comida escondida en lo de {grupo}. {lider} tiene que decidir.',
      opciones: [
        {
          id: 'perdonar',
          texto: 'Que devuelvan la mitad y no se hable más.',
          relato: '{grupo} devuelve la mitad de lo escondido.',
          afines: { avaricia: 0.4, firmeza: -0.6 },
          efectos: [{ 'pasar-reserva': 0.5 }, { vinculo: 'lider', cambia: 15 }, { programar: 'deuda-de-honor', 'en-meses': [12, 60] }],
        },
        {
          id: 'echarlos',
          texto: 'Que se vayan.',
          relato: '{comunidad} echa a {grupo}.',
          afines: { firmeza: 0.8 },
          efectos: [{ irse: 'grupo' }, { rasgo: 'firmeza', de: 'comunidad', cambia: 5 }],
        },
      ],
    },
    {
      id: 'deuda-de-honor',
      toca: 'grupo',
      peso: 0,
      pausa: 0,
      texto: '{grupo} quiere pagar lo que debe.',
      opciones: [{ id: 'aceptar', texto: 'Aceptar.', relato: '{grupo} salda su deuda.', efectos: [{ 'meses-de-comida': 0.5 }] }],
    },
  ]
}

export type RawFixture = ReturnType<typeof rawFixture>

/** La muestra validada; `change` la modifica antes de validar. */
export function fixtureScenario(change?: (raw: RawFixture) => void): Scenario {
  const raw = rawFixture()
  change?.(raw)
  const result = validateScenario(raw)
  if (!result.ok) throw new Error(result.errors.join('\n'))
  return result.value
}
