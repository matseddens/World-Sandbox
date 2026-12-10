import { z } from 'zod'
import { pointInPolygon } from './geometry.ts'

/** Versión del formato de mapa. Un cambio requiere migración o rechazo explícito (BLUEPRINT). */
export const MAP_SCHEMA_VERSION = 1

const pointSchema = z.object({ x: z.number().finite(), z: z.number().finite() })

const regionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  polygon: z.array(pointSchema).min(3),
  neighbors: z.array(z.string().min(1)),
})

const wallSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  path: z.array(pointSchema).min(2),
  /** Pares de regiones vecinas cuyo paso bloquea el muro mientras está en pie. */
  between: z.array(z.tuple([z.string().min(1), z.string().min(1)])).min(1),
})

const landmarkSchema = z.object({
  id: z.string().min(1),
  kind: z.literal('landing'),
  name: z.string().min(1),
  regionId: z.string().min(1),
  position: pointSchema,
})

const worldMapSchema = z.object({
  schemaVersion: z.literal(MAP_SCHEMA_VERSION),
  id: z.string().min(1),
  name: z.string().min(1),
  regions: z.array(regionSchema).min(1),
  walls: z.array(wallSchema),
  landmarks: z.array(landmarkSchema),
})

export type MapRegion = z.infer<typeof regionSchema>
export type MapWall = z.infer<typeof wallSchema>
export type MapLandmark = z.infer<typeof landmarkSchema>
export type WorldMap = z.infer<typeof worldMapSchema>

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; errors: string[] }

/**
 * Valida un mapa leído de JSON: primero la forma, después las referencias
 * (IDs únicos, vecinos existentes y recíprocos, muros entre vecinas,
 * desembarcos dentro de su región).
 */
export function validateWorldMap(input: unknown): ValidationResult<WorldMap> {
  if (typeof input !== 'object' || input === null) {
    return { ok: false, errors: ['El mapa debe ser un objeto JSON.'] }
  }

  const parsed = worldMapSchema.safeParse(input)
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((issue) => `${issue.path.join('.') || '(raíz)'}: ${issue.message}`),
    }
  }

  const map = parsed.data
  const errors = checkReferences(map)
  return errors.length === 0 ? { ok: true, value: map } : { ok: false, errors }
}

function checkReferences(map: WorldMap): string[] {
  const errors: string[] = []
  const regions = new Map(map.regions.map((region) => [region.id, region]))

  const seen = new Set<string>()
  for (const { id } of [...map.regions, ...map.walls, ...map.landmarks]) {
    if (seen.has(id)) errors.push(`ID repetido: "${id}".`)
    seen.add(id)
  }

  for (const region of map.regions) {
    for (const neighborId of region.neighbors) {
      if (neighborId === region.id) {
        errors.push(`La región "${region.id}" figura como vecina de sí misma.`)
        continue
      }
      const neighbor = regions.get(neighborId)
      if (!neighbor) {
        errors.push(`La región "${region.id}" tiene como vecina a "${neighborId}", que no existe.`)
      } else if (!neighbor.neighbors.includes(region.id)) {
        errors.push(`La adyacencia entre "${region.id}" y "${neighborId}" no es recíproca.`)
      }
    }
  }

  for (const wall of map.walls) {
    for (const [a, b] of wall.between) {
      const missing = [a, b].filter((id) => !regions.has(id))
      if (missing.length > 0) {
        errors.push(`El muro "${wall.id}" separa regiones que no existen: ${missing.map((id) => `"${id}"`).join(', ')}.`)
      } else if (!regions.get(a)!.neighbors.includes(b)) {
        errors.push(`El muro "${wall.id}" separa "${a}" y "${b}", que no son vecinas.`)
      }
    }
  }

  for (const landmark of map.landmarks) {
    const region = regions.get(landmark.regionId)
    if (!region) {
      errors.push(`"${landmark.id}" está en la región "${landmark.regionId}", que no existe.`)
    } else if (!pointInPolygon(landmark.position, region.polygon)) {
      errors.push(`"${landmark.id}" está fuera de la región "${region.id}".`)
    }
  }

  return errors
}
