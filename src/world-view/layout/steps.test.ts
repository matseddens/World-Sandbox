import { describe, expect, it } from 'vitest'
import { aldeaDeMuestra, loadIslaDelMuroMap } from '../../scenarios/isla-del-muro/index.ts'
import { groundOffsetAt, layoutSteps, levelAt, MAX_LEVEL, STEP_HEIGHT } from './steps.ts'
import { layoutVillage } from './village.ts'

const map = loadIslaDelMuroMap()
const region = map.regions.find((r) => r.id === aldeaDeMuestra.regionId)!
const village = layoutVillage(aldeaDeMuestra, region.polygon)
const steps = layoutSteps(aldeaDeMuestra, region.polygon, village)

describe('layoutSteps', () => {
  it('arma el mismo terreno con la misma semilla', () => {
    expect(layoutSteps(aldeaDeMuestra, region.polygon, village)).toEqual(steps)
  })

  it('cambia el terreno con otra semilla', () => {
    const other = { ...aldeaDeMuestra, seed: aldeaDeMuestra.seed + 1 }
    const otherVillage = layoutVillage(other, region.polygon)
    expect(layoutSteps(other, region.polygon, otherVillage).levels).not.toEqual(steps.levels)
  })

  it('usa niveles enteros entre 0 y el máximo', () => {
    for (const level of steps.levels) {
      expect(Number.isInteger(level)).toBe(true)
      expect(level).toBeGreaterThanOrEqual(0)
      expect(level).toBeLessThanOrEqual(MAX_LEVEL)
    }
  })

  it('tiene escalones: aparecen al menos dos niveles', () => {
    expect(new Set(steps.levels).size).toBeGreaterThanOrEqual(2)
  })

  it('el borde de la parcela queda al nivel del mapa, para empalmar con el resto de la isla', () => {
    for (let col = 0; col < steps.cols; col++) {
      expect(levelAt(steps, col, 0)).toBe(0)
      expect(levelAt(steps, col, steps.rows - 1)).toBe(0)
    }
    for (let row = 0; row < steps.rows; row++) {
      expect(levelAt(steps, 0, row)).toBe(0)
      expect(levelAt(steps, steps.cols - 1, row)).toBe(0)
    }
  })

  it('cada casa queda sobre suelo plano', () => {
    for (const house of village.houses) {
      const reach = Math.max(house.width, house.depth) / 2
      const center = groundOffsetAt(steps, house.position)
      for (const [dx, dz] of [
        [reach, reach],
        [-reach, reach],
        [reach, -reach],
        [-reach, -reach],
      ]) {
        expect(groundOffsetAt(steps, { x: house.position.x + dx, z: house.position.z + dz })).toBe(center)
      }
    }
  })
})

describe('groundOffsetAt', () => {
  it('devuelve la altura del nivel de la casilla', () => {
    const offset = groundOffsetAt(steps, aldeaDeMuestra.center)
    expect(offset / STEP_HEIGHT).toBeCloseTo(Math.round(offset / STEP_HEIGHT))
  })

  it('fuera de la parcela el suelo está al nivel del mapa', () => {
    expect(groundOffsetAt(steps, { x: 100, z: 100 })).toBe(0)
  })
})
