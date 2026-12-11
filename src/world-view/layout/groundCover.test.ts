import { describe, expect, it } from 'vitest'
import { aldeaDeMuestra, loadIslaDelMuroMap } from '../../scenarios/isla-del-muro/index.ts'
import { coverAt, layoutGroundCover, LINK_DIRECTIONS } from './groundCover.ts'
import { layoutSteps, tileOf } from './steps.ts'
import { doorOf, insideHouse, layoutVillage } from './village.ts'

const map = loadIslaDelMuroMap()
const region = map.regions.find((r) => r.id === aldeaDeMuestra.regionId)!

function build(site = aldeaDeMuestra) {
  const village = layoutVillage(site, region.polygon)
  const terrain = layoutSteps(site, region.polygon, village)
  const cover = layoutGroundCover(site, region.polygon, village, terrain)
  return { village, terrain, cover }
}

describe('layoutGroundCover', () => {
  it('da la misma cubierta con la misma semilla', () => {
    expect(build().cover).toEqual(build().cover)
  })

  it('pone la plaza en el centro de la aldea', () => {
    const { village, terrain, cover } = build()
    expect(coverAt(terrain, cover, village.plaza.center)).toBe('plaza')
  })

  it('une cada puerta con la plaza por casillas de camino vecinas', () => {
    const { village, terrain, cover } = build()
    const walkable = (index: number) => cover.tiles[index] === 'camino' || cover.tiles[index] === 'plaza'
    for (const house of village.houses) {
      const { col, row } = tileOf(terrain, doorOf(house))
      const start = row * terrain.cols + col
      expect(walkable(start)).toBe(true)
      // Recorrido por casillas transitables hasta llegar a la plaza.
      const seen = new Set([start])
      const queue = [start]
      let reached = false
      while (queue.length > 0 && !reached) {
        const index = queue.shift()!
        if (cover.tiles[index] === 'plaza') reached = true
        const c = index % terrain.cols
        for (const next of [index + 1, index - 1, index + terrain.cols, index - terrain.cols]) {
          if (next < 0 || next >= cover.tiles.length || seen.has(next) || !walkable(next)) continue
          if (Math.abs((next % terrain.cols) - c) > 1) continue
          seen.add(next)
          queue.push(next)
        }
      }
      expect(reached).toBe(true)
    }
  })

  it('ningún camino pasa por debajo de una casa', () => {
    const { village, terrain, cover } = build()
    cover.tiles.forEach((tile, index) => {
      if (tile !== 'camino') return
      const point = {
        x: terrain.origin.x + ((index % terrain.cols) + 0.5) * terrain.tile,
        z: terrain.origin.z + (Math.floor(index / terrain.cols) + 0.5) * terrain.tile,
      }
      for (const house of village.houses) expect(insideHouse(house, point)).toBe(false)
    })
  })

  it('siembra algunos campos', () => {
    const { cover } = build()
    const fields = cover.tiles.map((tile, index) => (tile === 'campo' ? index : -1)).filter((index) => index >= 0)
    expect(fields.length).toBeGreaterThanOrEqual(6)
  })
})

describe('plaza', () => {
  it('tiene borde irregular: no llena el círculo que la contiene', () => {
    const { village, terrain, cover } = build()
    let inCircle = 0
    let plaza = 0
    cover.tiles.forEach((tile, index) => {
      const x = terrain.origin.x + ((index % terrain.cols) + 0.5) * terrain.tile
      const z = terrain.origin.z + (Math.floor(index / terrain.cols) + 0.5) * terrain.tile
      if (Math.hypot(x - village.plaza.center.x, z - village.plaza.center.z) <= village.plaza.radius) inCircle++
      if (tile === 'plaza') plaza++
    })
    expect(plaza).toBeGreaterThanOrEqual(5)
    expect(plaza).toBeLessThan(inCircle)
  })

  it('es una sola mancha de casillas vecinas', () => {
    const { terrain, cover } = build()
    const tiles = cover.tiles.map((tile, index) => (tile === 'plaza' ? index : -1)).filter((index) => index >= 0)
    const seen = new Set([tiles[0]])
    const queue = [tiles[0]]
    while (queue.length > 0) {
      const index = queue.shift()!
      const c = index % terrain.cols
      for (const next of [index + 1, index - 1, index + terrain.cols, index - terrain.cols]) {
        if (seen.has(next) || cover.tiles[next] !== 'plaza' || Math.abs((next % terrain.cols) - c) > 1) continue
        seen.add(next)
        queue.push(next)
      }
    }
    expect(seen.size).toBe(tiles.length)
  })
})

describe('enlaces de camino', () => {
  it('cada casilla de camino sigue hacia algún lado', () => {
    const { cover } = build()
    cover.tiles.forEach((tile, index) => {
      if (tile === 'camino') expect(cover.links[index]).toBeGreaterThan(0)
    })
  })

  it('los enlaces entre casillas de camino van en los dos sentidos', () => {
    const { terrain, cover } = build()
    cover.tiles.forEach((tile, index) => {
      if (tile !== 'camino') return
      LINK_DIRECTIONS.forEach(({ dc, dr, bit, opposite }) => {
        const next = index + dr * terrain.cols + dc
        if (!(cover.links[index] & bit) || cover.tiles[next] !== 'camino') return
        expect(cover.links[next] & opposite).toBeTruthy()
      })
    })
  })

  it('la casilla frente a cada puerta se enlaza hacia la casa', () => {
    const { village, terrain, cover } = build()
    for (const house of village.houses) {
      const door = doorOf(house)
      const { col, row } = tileOf(terrain, door)
      const index = row * terrain.cols + col
      if (cover.tiles[index] !== 'camino') continue
      const toHouse = { x: house.position.x - door.x, z: house.position.z - door.z }
      const link = LINK_DIRECTIONS.find(({ dc, dr }) => dc * toHouse.x + dr * toHouse.z > 0 && (dc !== 0) === Math.abs(toHouse.x) > Math.abs(toHouse.z))!
      expect(cover.links[index] & link.bit).toBeTruthy()
    }
  })
})
