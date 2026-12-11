import { describe, expect, it } from 'vitest'
import { pointInPolygon } from '../../contracts/geometry.ts'
import { loadIslaDelMuroMap, aldeaDeMuestra } from '../../scenarios/isla-del-muro/index.ts'
import { layoutVillage, TREE_CLEARANCE } from './village.ts'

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
        expect(Math.hypot(tree.x - house.position.x, tree.z - house.position.z)).toBeGreaterThanOrEqual(TREE_CLEARANCE)
      }
    }
  })
})
