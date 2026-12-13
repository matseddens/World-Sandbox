import { describe, expect, it } from 'vitest'
import { pointInPolygon } from '../../contracts/geometry.ts'
import { aldeasDeMuestra, loadIslaDelMuroMap, paisajeIslaDelMuro } from '../../scenarios/isla-del-muro/index.ts'
import { createIslandSurface } from '../island/surface.ts'
import { doorOf, fieldDistance, insideHouse, layoutVillage } from './village.ts'

const map = loadIslaDelMuroMap()
const surface = createIslandSurface(map, paisajeIslaDelMuro)

describe.each(aldeasDeMuestra.map((site) => [site.id, site] as const))('layoutVillage: %s', (_, site) => {
  const region = map.regions.find((r) => r.id === site.regionId)!
  const layout = layoutVillage(site, region.polygon, surface)
  const { houses, plaza, paths, fields, walks } = layout

  it('arma la misma aldea con la misma semilla, y otra con otra', () => {
    expect(layoutVillage(site, region.polygon, surface)).toEqual(layout)
    expect(layoutVillage({ ...site, seed: site.seed + 1 }, region.polygon, surface).houses).not.toEqual(houses)
  })

  it('ubica todas las casas en tierra firme de su región', () => {
    expect(houses).toHaveLength(site.houses)
    for (const { position } of houses) {
      expect(pointInPolygon(position, region.polygon)).toBe(true)
      expect(surface.coastAt(position)).toBeGreaterThan(0)
      expect(surface.riverAt(position)).toBeGreaterThan(0)
    }
  })

  it('no pone casas sobre la plaza, y cada puerta mira hacia ella', () => {
    const toPlaza = (p: { x: number; z: number }) => Math.hypot(p.x - plaza.center.x, p.z - plaza.center.z)
    for (const house of houses) {
      const door = doorOf(house)
      expect(toPlaza(house.position)).toBeGreaterThan(plaza.radius)
      expect(insideHouse(house, door)).toBe(false)
      expect(toPlaza(door)).toBeLessThan(toPlaza(house.position))
    }
  })

  it('llega por camino de la plaza a cada puerta sin atravesar casas', () => {
    expect(walks).toHaveLength(houses.length)
    for (const walk of walks) {
      expect(walk[0]).toEqual(plaza.center)
      for (const point of walk) expect(houses.some((house) => insideHouse(house, point))).toBe(false)
    }
  })

  it('no siembra sobre casas ni caminos', () => {
    expect(fields.length).toBeGreaterThan(2)
    for (const field of fields) {
      for (const house of houses) expect(fieldDistance(field, house.position)).toBeGreaterThan(0)
      for (const { line } of paths) for (const point of line) expect(fieldDistance(field, point)).toBeGreaterThan(0)
    }
  })
})
