import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { repeatsPerUnit } from '../art/catalog.ts'

/**
 * Junta piezas fijas por material: cientos de tablas, techos y piedras se
 * dibujan en pocas llamadas. Cada pieza lleva su color en los vértices.
 */
export class StaticBatch {
  private readonly parts = new Map<THREE.Material, THREE.BufferGeometry[]>()
  private readonly color = new THREE.Color()

  add(geometry: THREE.BufferGeometry, material: THREE.Material, matrix: THREE.Matrix4, color = 0xffffff) {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry.clone()
    flat.applyMatrix4(matrix)
    flat.computeVertexNormals()
    const count = flat.attributes.position.count
    const colors = new Float32Array(count * 3)
    this.color.setHex(color)
    for (let i = 0; i < count; i++) colors.set([this.color.r, this.color.g, this.color.b], i * 3)
    flat.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    const list = this.parts.get(material)
    if (list) list.push(flat)
    else this.parts.set(material, [flat])
  }

  build(): THREE.Group {
    const group = new THREE.Group()
    for (const [material, geometries] of this.parts) {
      group.add(new THREE.Mesh(mergeGeometries(geometries), material))
      for (const geometry of geometries) geometry.dispose()
    }
    return group
  }
}

/** Ubica una pieza dentro del marco de un objeto, girada sobre el eje vertical. */
export function place(x: number, y: number, z: number, turnY = 0): THREE.Matrix4 {
  return pose(x, y, z, 0, turnY, 0)
}

export function pose(x: number, y: number, z: number, rx: number, ry: number, rz: number): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
    new THREE.Vector3(1, 1, 1),
  )
}

/** Caja con la textura a la escala del mundo en todas sus caras. */
export function box(width: number, height: number, depth: number): THREE.BoxGeometry {
  const geometry = new THREE.BoxGeometry(width, height, depth)
  const uv = geometry.attributes.uv
  const density = repeatsPerUnit(32)
  // Orden de caras de BoxGeometry: +x, -x, +y, -y, +z, -z; 4 vértices por cara.
  const faces = [
    [depth, height],
    [depth, height],
    [width, depth],
    [width, depth],
    [width, height],
    [width, height],
  ]
  faces.forEach(([u, v], face) => {
    for (let k = face * 4; k < face * 4 + 4; k++) uv.setXY(k, uv.getX(k) * u * density, uv.getY(k) * v * density)
  })
  return geometry
}

/** Escala las UV de una pieza que mide u × v en el mundo. */
export function scaleUvs<T extends THREE.BufferGeometry>(geometry: T, u: number, v: number): T {
  const uv = geometry.attributes.uv
  const density = repeatsPerUnit(32)
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * u * density, uv.getY(i) * v * density)
  return geometry
}
