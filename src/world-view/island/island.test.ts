import { describe, expect, it } from 'vitest'
import { aldeasDeMuestra, loadIslaDelMuroMap, paisajeIslaDelMuro } from '../../scenarios/isla-del-muro/index.ts'
import { fieldDistance, insideHouse, layoutVillage, villagePads } from '../layout/village.ts'
import { nearestOnLine } from './lines.ts'
import { createIslandSurface, gridHeightAt, sampleHeights } from './surface.ts'
import { createForest, layoutVegetation } from './vegetation.ts'

const map = loadIslaDelMuroMap()
const surface = createIslandSurface(map, paisajeIslaDelMuro)
const villages = aldeasDeMuestra.map((site) => layoutVillage(site, map.regions.find((r) => r.id === site.regionId)!.polygon, surface))

describe('superficie de la isla', () => {
  it('deja el mar abajo y las aldeas arriba del agua', () => {
    expect(surface.heightAt({ x: surface.bounds.minX, z: 0 })).toBeLessThan(0)
    for (const { center } of aldeasDeMuestra) expect(surface.heightAt(center)).toBeGreaterThan(0)
  })

  it('la montaña es lo más alto de la isla', () => {
    const { summit } = paisajeIslaDelMuro.mountains[0]
    const top = Math.max(...[-0.4, 0, 0.4].map((d) => surface.heightAt({ x: summit.x + d, z: summit.z })))
    for (const { center } of aldeasDeMuestra) expect(top).toBeGreaterThan(surface.heightAt(center) + 1)
  })

  it('los ríos nunca suben', () => {
    expect(surface.rivers).toHaveLength(paisajeIslaDelMuro.rivers.length)
    for (const { levels } of surface.rivers) {
      for (let i = 1; i < levels.length; i++) expect(levels[i]).toBeLessThanOrEqual(levels[i - 1])
    }
  })

  it('nivela el suelo debajo de cada casa', () => {
    const grid = sampleHeights(surface, 0.07, villages.flatMap(villagePads))
    for (const house of villages.flatMap((village) => village.houses)) {
      const { x, z } = house.position
      const heights = [-0.1, 0.1].flatMap((d) => [gridHeightAt(grid, { x: x + d, z }), gridHeightAt(grid, { x, z: z + d })])
      expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(0.06)
    }
  })
})

describe('vegetación', () => {
  const plant = () => layoutVegetation(map, surface, createForest(paisajeIslaDelMuro.seed), villages, paisajeIslaDelMuro.seed)
  const plants = plant()

  it('repite los mismos bosques con la misma semilla', () => {
    expect(plants.length).toBeGreaterThan(500)
    expect(plant()).toEqual(plants)
  })

  it('no crece en el mar, los ríos, el muro ni lo que usa la gente', () => {
    for (const { position } of plants) {
      expect(surface.coastAt(position)).toBeGreaterThan(0)
      expect(surface.riverAt(position)).toBeGreaterThan(0)
      for (const wall of map.walls) expect(nearestOnLine(wall.path, position).distance).toBeGreaterThan(0.2)
      for (const { houses, fields, paths } of villages) {
        expect(houses.some((house) => insideHouse(house, position))).toBe(false)
        expect(fields.some((field) => fieldDistance(field, position) < 0)).toBe(false)
        expect(paths.some(({ line, width }) => nearestOnLine(line, position).distance < width)).toBe(false)
      }
    }
  })
})
