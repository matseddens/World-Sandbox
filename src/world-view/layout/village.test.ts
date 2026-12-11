import { describe, expect, it } from 'vitest'
import { pointInPolygon } from '../../contracts/geometry.ts'
import { loadIslaDelMuroMap, aldeaDeMuestra } from '../../scenarios/isla-del-muro/index.ts'
import { doorOf, insideHouse, layoutVillage, TREE_CLEARANCE } from './village.ts'

const map = loadIslaDelMuroMap()
const region = map.regions.find((r) => r.id === aldeaDeMuestra.regionId)!

describe('layoutVillage', () => {
  it('arma la misma aldea con la misma semilla y región', () => {
    expect(layoutVillage(aldeaDeMuestra, region.polygon)).toEqual(layoutVillage(aldeaDeMuestra, region.polygon))
  })

  it('cambia la aldea con otra semilla', () => {
    const other = layoutVillage({ ...aldeaDeMuestra, seed: aldeaDeMuestra.seed + 1 }, region.polygon)
    expect(other.houses).not.toEqual(layoutVillage(aldeaDeMuestra, region.polygon).houses)
  })

  it('ubica todas las casas pedidas dentro de la región', () => {
    const { houses } = layoutVillage(aldeaDeMuestra, region.polygon)
    expect(houses).toHaveLength(aldeaDeMuestra.houses)
    for (const house of houses) expect(pointInPolygon(house.position, region.polygon)).toBe(true)
  })

  it('no planta árboles encima de las casas', () => {
    const { houses, trees } = layoutVillage(aldeaDeMuestra, region.polygon)
    for (const tree of trees) {
      for (const house of houses) {
        expect(Math.hypot(tree.position.x - house.position.x, tree.position.z - house.position.z)).toBeGreaterThanOrEqual(TREE_CLEARANCE)
      }
    }
  })

  it('agrupa los árboles en arboledas', () => {
    const { trees } = layoutVillage(aldeaDeMuestra, region.polygon)
    expect(trees.length).toBeGreaterThan(20)
    // En una arboleda casi todo árbol tiene otro cerca.
    const withNeighbor = trees.filter((tree) =>
      trees.some((other) => other !== tree && Math.hypot(other.position.x - tree.position.x, other.position.z - tree.position.z) < 0.3),
    )
    expect(withNeighbor.length / trees.length).toBeGreaterThan(0.85)
  })

  it('cada puerta mira hacia la plaza y queda afuera de la casa', () => {
    const { houses, plaza } = layoutVillage(aldeaDeMuestra, region.polygon)
    for (const house of houses) {
      const door = doorOf(house)
      expect(insideHouse(house, door)).toBe(false)
      const fromCenter = Math.hypot(house.position.x - plaza.center.x, house.position.z - plaza.center.z)
      const fromDoor = Math.hypot(door.x - plaza.center.x, door.z - plaza.center.z)
      expect(fromDoor).toBeLessThan(fromCenter)
    }
  })

  it('no pone casas sobre la plaza', () => {
    const { houses, plaza } = layoutVillage(aldeaDeMuestra, region.polygon)
    for (const house of houses) {
      expect(Math.hypot(house.position.x - plaza.center.x, house.position.z - plaza.center.z)).toBeGreaterThan(plaza.radius)
    }
  })
})
