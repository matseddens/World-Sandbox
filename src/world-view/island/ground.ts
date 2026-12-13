import * as THREE from 'three'
import type { Point } from '../../contracts/geometry.ts'
import { repeatsPerUnit, TEXELS_PER_UNIT } from '../art/catalog.ts'
import { withArt } from '../art/loader.ts'
import { fieldDistance, type VillageLayout } from '../layout/village.ts'
import { paintField, paintGround, paintPath, pixelTexture } from '../ps1.ts'
import { nearestOnLine } from './lines.ts'
import { createNoise } from './noise.ts'
import { paintedMaterial } from './painted.ts'
import { gridHeightAt, type HeightGrid, type IslandSurface } from './surface.ts'

/** Resolución de las máscaras. El borde fino lo saca el sombreador del valor interpolado. */
const MASK_CELL = 0.04
/** Costa, río y bosque cambian despacio: alcanza con medir menos puntos. */
const COARSE = 2
/** Distancias que entran en un canal, a cada lado del borde. */
const PATH_RANGE = 0.1
const FIELD_RANGE = 0.15
const RIVER_RANGE = 0.3
const COAST_RANGE = 2

export interface GroundMasks {
  /** R: camino o plaza, G: campo, A: giro de los surcos. */
  use: THREE.DataTexture
  /** R: costa, G: río, B: bosque. */
  water: THREE.DataTexture
  origin: THREE.Vector2
  size: THREE.Vector2
}

/** Distancia con signo (positiva adentro) a un byte, con el borde en el medio. */
const encode = (inside: number, range: number) => Math.round(255 * Math.min(1, Math.max(0, 0.5 + inside / (2 * range))))

export function buildMasks(surface: IslandSurface, villages: readonly VillageLayout[], forest: (point: Point) => number, seed: number): GroundMasks {
  const { minX, maxX, minZ, maxZ } = surface.bounds
  const cols = Math.ceil((maxX - minX) / MASK_CELL / COARSE) * COARSE
  const rows = Math.ceil((maxZ - minZ) / MASK_CELL / COARSE) * COARSE
  const use = new Uint8Array(cols * rows * 4)
  const waterCols = Math.ceil(cols / COARSE)
  const waterRows = Math.ceil(rows / COARSE)
  const water = new Uint8Array(waterCols * waterRows * 4)
  const wobble = createNoise(seed + 91)
  const pointAt = (col: number, row: number): Point => ({ x: minX + (col + 0.5) * MASK_CELL, z: minZ + (row + 0.5) * MASK_CELL })

  for (let row = 0; row < waterRows; row++) {
    for (let col = 0; col < waterCols; col++) {
      const point = pointAt((col + 0.5) * COARSE - 0.5, (row + 0.5) * COARSE - 0.5)
      const i = (row * waterCols + col) * 4
      water[i] = encode(surface.coastAt(point), COAST_RANGE)
      water[i + 1] = encode(-surface.riverAt(point), RIVER_RANGE)
      water[i + 2] = Math.round(255 * forest(point))
      water[i + 3] = 255
    }
  }

  const stamp = (center: Point, reach: number, paint: (point: Point, index: number) => void) => {
    const c0 = Math.max(0, Math.floor((center.x - reach - minX) / MASK_CELL))
    const c1 = Math.min(cols - 1, Math.ceil((center.x + reach - minX) / MASK_CELL))
    const r0 = Math.max(0, Math.floor((center.z - reach - minZ) / MASK_CELL))
    const r1 = Math.min(rows - 1, Math.ceil((center.z + reach - minZ) / MASK_CELL))
    for (let row = r0; row <= r1; row++) for (let col = c0; col <= c1; col++) paint(pointAt(col, row), (row * cols + col) * 4)
  }
  for (const village of villages) {
    const { plaza } = village
    stamp(plaza.center, plaza.radius + 0.3, (p, i) => {
      const edge = plaza.radius * (0.72 + 0.6 * (wobble(p.x * 3.2, p.z * 3.2) - 0.25)) - Math.hypot(p.x - plaza.center.x, p.z - plaza.center.z)
      use[i] = Math.max(use[i], encode(edge, PATH_RANGE))
    })
    for (const { line, width } of village.paths) {
      for (let k = 0; k + 1 < line.length; k++) {
        const segment = [line[k], line[k + 1]]
        stamp(line[k], width + PATH_RANGE + Math.hypot(line[k + 1].x - line[k].x, line[k + 1].z - line[k].z), (p, i) => {
          // La huella se ensancha y se afina: nadie pisa siempre el mismo lugar.
          const wide = width * (0.65 + 0.8 * wobble(p.x * 6, p.z * 6))
          use[i] = Math.max(use[i], encode(wide - nearestOnLine(segment, p).distance, PATH_RANGE))
        })
      }
    }
    for (const field of village.fields) {
      stamp(field.center, (field.width + field.depth) / 2 + FIELD_RANGE, (p, i) => {
        const inside = encode(-fieldDistance(field, p), FIELD_RANGE)
        if (inside <= use[i + 1]) return
        use[i + 1] = inside
        use[i + 3] = Math.round((255 * field.rotation) / Math.PI)
      })
    }
  }

  return {
    use: maskTexture(use, cols, rows),
    water: maskTexture(water, waterCols, waterRows),
    origin: new THREE.Vector2(minX, minZ),
    size: new THREE.Vector2(cols * MASK_CELL, rows * MASK_CELL),
  }
}

function maskTexture(data: Uint8Array<ArrayBuffer>, cols: number, rows: number): THREE.DataTexture {
  const texture = new THREE.DataTexture(data, cols, rows, THREE.RGBAFormat)
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

/** La malla de toda la isla, pintada por el sombreador: pasto a manchas, huellas, campos, playa y roca. */
export function buildGround(grid: HeightGrid, masks: GroundMasks): THREE.Mesh {
  const { cols, rows, cell, bounds, heights } = grid
  const positions = new Float32Array(cols * rows * 3)
  const normals = new Float32Array(cols * rows * 3)
  const normal = new THREE.Vector3()
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const i = row * cols + col
      const x = bounds.minX + col * cell
      const z = bounds.minZ + row * cell
      positions.set([x, heights[i], z], i * 3)
      normal
        .set(
          gridHeightAt(grid, { x: x - cell, z }) - gridHeightAt(grid, { x: x + cell, z }),
          2 * cell,
          gridHeightAt(grid, { x, z: z - cell }) - gridHeightAt(grid, { x, z: z + cell }),
        )
        .normalize()
      normals.set([normal.x, normal.y, normal.z], i * 3)
    }
  }
  const index: number[] = []
  for (let row = 0; row + 1 < rows; row++) {
    for (let col = 0; col + 1 < cols; col++) {
      const a = row * cols + col
      const c = a + cols
      // El fondo del mar no se ve: esas celdas no se dibujan.
      if (Math.max(heights[a], heights[a + 1], heights[c], heights[c + 1]) < -0.12) continue
      index.push(a, c, a + 1, a + 1, c, c + 1)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  geometry.setIndex(index)

  const material = paintedMaterial({
    name: 'suelo',
    declarations: /* glsl */ `
    uniform sampler2D tGrass, tPath, tField, mUse, mWater;
    uniform vec2 maskOrigin, maskSize;
    `,
    body: /* glsl */ `
    const float DENSITY = ${TEXELS_PER_UNIT.toFixed(3)};
    const float REPEAT = ${repeatsPerUnit(32).toFixed(3)};
    // Todo se decide por píxel de dibujo, así los bordes quedan duros y en escala.
    vec2 cell = floor(vWorld.xz * DENSITY) / DENSITY;
    vec2 maskUv = (cell - maskOrigin) / maskSize;
    vec4 use = texture2D(mUse, maskUv);
    vec4 wet = texture2D(mWater, maskUv);
    float coast = (wet.r - 0.5) * ${(2 * COAST_RANGE).toFixed(2)};
    float river = (wet.g - 0.5) * ${(2 * RIVER_RANGE).toFixed(2)};
    float slope = 1.0 - normalize(vWorldNormal).y;
    // De lejos el grano se apaga para que no titile.
    float grain = (hash21(floor(vWorld.xz * DENSITY * 0.5)) - 0.5) * (1.0 - smoothstep(0.4, 2.0, fwidth(vWorld.x * DENSITY)));

    float patches = fractal21(cell * 1.25) + grain * 0.05;
    vec3 tone = c_grass;
    if (patches < 0.36) tone = c_grassDark;
    else if (patches > 0.66) tone = c_grassDry;
    else if (patches > 0.55) tone = c_grassLight;
    if (wet.b + grain * 0.25 > 0.45) tone = mix(c_forestFloor, tone, patches > 0.6 ? 0.45 : 0.12);
    paint = texture2D(tGrass, vWorld.xz * REPEAT).rgb / c_grass * tone;

    // Matas: pocas marcas de tres píxeles, agrupadas, para que el pasto tenga cuerpo.
    vec2 tuft = floor(vWorld.xz * DENSITY / 9.0);
    vec2 inTuft = floor(vWorld.xz * DENSITY) - tuft * 9.0;
    float tuftRoll = hash21(tuft + 3.7);
    vec2 offset = floor(vec2(hash21(tuft), hash21(tuft + 9.1)) * 5.0) + 1.0;
    vec2 blade = inTuft - offset;
    bool isBlade = (blade.y == 0.0 && (blade.x == 0.0 || blade.x == 2.0)) || (blade.y == 1.0 && blade.x >= 0.0 && blade.x <= 2.0);
    if (isBlade && tuftRoll > 0.55 && fractal21(cell * 2.4 + 5.0) > 0.46 && fwidth(vWorld.x * DENSITY) < 2.0) paint *= tuftRoll > 0.8 ? 1.3 : 0.72;

    // Barrancas y bordes de terraza: tierra a la vista.
    float bank = slope + (fractal21(cell * 5.0) - 0.5) * 0.12;
    if (bank > 0.25) paint = mix(c_earth, c_dirtDark, step(0.5, fractal21(vec2(cell.x + cell.y, vWorld.y * 14.0) * 3.0)));

    // Campos: surcos en la dirección de cada campo.
    if (use.g + grain * 0.06 > 0.5) {
      float turn = use.a * PI;
      vec2 row = vec2(vWorld.x * cos(turn) - vWorld.z * sin(turn), vWorld.x * sin(turn) + vWorld.z * cos(turn));
      paint = texture2D(tField, row * REPEAT * 0.5).rgb;
      if (fractal21(cell * 3.0) > 0.6) paint *= vec3(0.86, 0.95, 0.7);
    }

    // Huellas: tierra clara en el medio y pasto pisado en el borde.
    float path = use.r + grain * 0.12 + (fractal21(cell * 9.0) - 0.5) * 0.16;
    if (path > 0.5) paint = texture2D(tPath, vWorld.xz * REPEAT).rgb * (path > 0.78 ? 1.25 : 1.02);
    else if (path > 0.34) paint = mix(paint, c_dirtDark, 0.42);

    // Orillas.
    if (river > -0.07 + grain * 0.05) paint = river > 0.0 ? c_earthDark : c_dirtDark;
    float beach = coast + (fractal21(cell * 2.2) - 0.5) * 0.5;
    if (vWorld.y < 0.2 && beach < 0.42 && slope < 0.2) paint = patches > 0.52 ? c_sand : c_dirtLight;
    if (vWorld.y < 0.035) paint = c_dirtDark;

    // Montaña: roca en vetas y nieve donde puede apoyarse.
    float high = vWorld.y + (fractal21(cell * 1.6) - 0.5) * 0.7;
    if (high > 1.05 || (vWorld.y > 0.62 && slope > 0.3)) {
      float vein = fractal21(vec2(cell.x * 2.2 + cell.y * 1.1, vWorld.y * 5.0));
      paint = vein < 0.4 ? c_rockDark : (vein > 0.62 ? c_rockLight : c_rock);
      if (high < 1.5 && slope < 0.16) paint = mix(c_grassDark, c_rock, 0.35);
      if (high > 2.15 && slope < 0.42 + (high - 2.15) * 0.4) paint = c_snow;
    }
    `,
    uniforms: {
      tGrass: { value: withArt(pixelTexture(32, 101, paintGround), 'pasto') },
      tPath: { value: withArt(pixelTexture(32, 701, paintPath), 'camino') },
      tField: { value: withArt(pixelTexture(32, 801, paintField), 'campo') },
      mUse: { value: masks.use },
      mWater: { value: masks.water },
      maskOrigin: { value: masks.origin },
      maskSize: { value: masks.size },
    },
    colors: ['grass', 'grassDark', 'grassLight', 'grassDry', 'forestFloor', 'earth', 'earthDark', 'dirtDark', 'dirtLight', 'sand', 'rock', 'rockDark', 'rockLight', 'snow'],
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'suelo'
  return mesh
}
