import { describe, expect, it } from 'vitest'
import islaDelMuro from '../scenarios/isla-del-muro/map.json'
import { MAP_SCHEMA_VERSION, validateWorldMap, type WorldMap } from './map.ts'

/** Copia profunda del mapa de la isla para romperlo en cada prueba. */
function islandCopy(): WorldMap {
  return structuredClone(islaDelMuro) as WorldMap
}

function expectRejected(input: unknown, fragment: string) {
  const result = validateWorldMap(input)
  expect(result.ok).toBe(false)
  if (!result.ok) {
    expect(result.errors.join('\n')).toContain(fragment)
  }
}

describe('validateWorldMap', () => {
  it('acepta el mapa de la isla del muro', () => {
    const result = validateWorldMap(islaDelMuro)
    if (!result.ok) throw new Error(result.errors.join('\n'))
    expect(result.value.schemaVersion).toBe(MAP_SCHEMA_VERSION)
  })

  it('rechaza un vecino que apunta a una región inexistente', () => {
    const map = islandCopy()
    map.regions[0].neighbors.push('region-fantasma')
    expectRejected(map, 'region-fantasma')
  })

  it('rechaza una adyacencia que no es recíproca', () => {
    const map = islandCopy()
    const [a, b] = map.regions
    a.neighbors = a.neighbors.filter((id) => id !== b.id)
    expectRejected(map, 'recíproca')
  })

  it('rechaza una región vecina de sí misma', () => {
    const map = islandCopy()
    map.regions[0].neighbors.push(map.regions[0].id)
    expectRejected(map, 'sí misma')
  })

  it('rechaza IDs repetidos', () => {
    const map = islandCopy()
    map.walls[0].id = map.regions[0].id
    expectRejected(map, 'repetido')
  })

  it('rechaza un muro entre regiones inexistentes', () => {
    const map = islandCopy()
    map.walls[0].between.push(['noroeste', 'region-fantasma'])
    expectRejected(map, 'region-fantasma')
  })

  it('rechaza un muro entre regiones que no son vecinas', () => {
    const map = islandCopy()
    map.walls[0].between.push(['noroeste', 'sureste'])
    expectRejected(map, 'no son vecinas')
  })

  it('rechaza un desembarco en una región inexistente', () => {
    const map = islandCopy()
    map.landmarks[0].regionId = 'region-fantasma'
    expectRejected(map, 'region-fantasma')
  })

  it('rechaza un desembarco fuera de su región', () => {
    const map = islandCopy()
    map.landmarks[0].position = { x: 50, z: 50 }
    expectRejected(map, 'fuera de la región')
  })

  it('rechaza otra versión del formato', () => {
    const map = { ...islandCopy(), schemaVersion: MAP_SCHEMA_VERSION + 1 }
    expectRejected(map, 'schemaVersion')
  })

  it('rechaza un polígono con menos de tres puntos', () => {
    const map = islandCopy()
    map.regions[0].polygon = map.regions[0].polygon.slice(0, 2)
    expectRejected(map, 'polygon')
  })

  it('rechaza algo que no es un mapa', () => {
    expectRejected('no soy un mapa', 'objeto')
    expectRejected(null, 'objeto')
  })
})
