import * as THREE from 'three'
import { projectedPixels, screenDirection } from '../camera.ts'
import type { Point } from '../../contracts/geometry.ts'
import { createRandom, deriveSeed, type Random } from '../../contracts/random.ts'
import type { VillageSite } from '../../contracts/village.ts'
import { CHARACTER_WORLD_HEIGHT, chooseAnimation, frameCount, type AnimationName } from '../art/catalog.ts'
import { artCatalog, loadImage } from '../art/loader.ts'
import { characterPixels } from '../pixels.ts'
import { createCharacterMaterials } from './characterMaterial.ts'
import { createOutfit, dress, type Outfit } from './outfit.ts'

/**
 * Habitantes de la aldea como sprites. Si hay personajes dibujados en
 * src/assets/personajes, cada habitante toma uno; si no, se usan los
 * provisorios de 16×24 dibujados por código. Ver docs/RECURSOS.md.
 */
const SPRITE_HEIGHT = CHARACTER_WORLD_HEIGHT
const FRAME_SECONDS = 0.18
const SHADOW_RADIUS = 0.032
const PROVISIONAL_W = 16
const PROVISIONAL_H = 24

const SKIN = ['#e0b48a', '#c68e62', '#8d5a3b', '#f0c8a0']
const HAIR = ['#2b1d14', '#6b3a1e', '#c9a04a', '#7a7a7a', '#a33a1e']
const TUNIC = ['#3d5a80', '#8c3b2e', '#4f6b3a', '#7a5c8a', '#b08a3e', '#2f5d5d']
const PANTS = ['#3a2f28', '#4a4a52', '#5c4630']

/** Una tira de cuadros con su textura propia (cada habitante mueve su desplazamiento). */
interface Strip {
  texture: THREE.Texture
  frames: number
  aspect: number
}

type StripSet = Partial<Record<AnimationName, Strip>>

interface Walker {
  sprite: THREE.Sprite
  /** El mismo dibujo como silueta, para seguirlo cuando pasa detrás de una casa. */
  hidden: THREE.Sprite
  /** Mancha oscura en el suelo, como las sombras de personaje de un juego táctico. */
  shadow: THREE.Mesh
  strips: StripSet
  current: AnimationName | null
  /** Recorrido cerrado por los caminos. */
  route: RoutePoint[]
  speed: number
  pause: number
  leg: number
  waiting: number
  frameClock: number
  frame: number
  towardCamera: boolean
  facingRight: boolean
}

interface RoutePoint extends Point {
  /** Donde se detiene: la plaza o una puerta. */
  stop: boolean
}

/** Desde dónde y a qué tamaño se miran los personajes. */
export interface Eye {
  camera: THREE.PerspectiveCamera
  /** Giro de la cámara, para elegir el sprite según cómo se ve el movimiento. */
  heading: number
  /** Tamaño del dibujo en píxeles. */
  resolution: THREE.Vector2
  /** Mostrar la silueta de quien queda tapado. */
  showHidden: boolean
}

export interface Villagers {
  group: THREE.Group
  update(deltaSeconds: number, eye: Eye): void
  dispose(): void
}

export function createVillagers(
  site: VillageSite,
  walks: readonly (readonly Point[])[],
  groundAt: (point: Point) => number,
): Villagers {
  const group = new THREE.Group()
  const random = createRandom(deriveSeed(site.seed, 'habitantes'))
  const walkers: Walker[] = []
  const characterNames = Object.keys(artCatalog.characters).sort()
  const materials = createCharacterMaterials()
  let disposed = false
  const shadowGeometry = new THREE.CircleGeometry(SHADOW_RADIUS, 10).rotateX(-Math.PI / 2)
  const shadowMaterial = new THREE.MeshBasicMaterial({ color: 0x1a1208, transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })

  for (let i = 0; i < site.villagers && walks.length > 0; i++) {
    const sprite = new THREE.Sprite(materials.body())
    const hidden = new THREE.Sprite(materials.hidden())
    for (const part of [sprite, hidden]) part.center.set(0.5, 0)
    // Primero las siluetas: así solo tapan las construcciones, no los vecinos.
    hidden.renderOrder = 1
    sprite.renderOrder = 2
    const route = roundTrip([pick(walks, random), pick(walks, random)], random)
    const start = Math.floor(random() * route.length)
    sprite.position.set(route[start].x, groundAt(route[start]), route[start].z)
    group.add(sprite, hidden)
    const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial)
    shadow.scale.set(1, 1, 0.55)
    shadow.userData.flatShadow = true
    group.add(shadow)
    const walker: Walker = {
      sprite,
      hidden,
      shadow,
      strips: provisionalStrips(random),
      current: null,
      route,
      speed: 0.06 + random() * 0.05,
      pause: 0.6 + random() * 1.6,
      leg: (start + 1) % route.length,
      waiting: random() * 2,
      frameClock: 0,
      frame: 0,
      towardCamera: true,
      facingRight: false,
    }
    walkers.push(walker)

    // Personaje dibujado: se elige siempre el mismo para la misma semilla.
    if (characterNames.length > 0) {
      const name = characterNames[Math.floor(random() * characterNames.length)]
      loadCharacter(artCatalog.characters[name], createOutfit(site.color, random))
        .then((strips) => {
          if (disposed) return disposeStrips(strips)
          disposeStrips(walker.strips)
          walker.strips = strips
          walker.current = null
        })
        .catch((error: unknown) => console.warn(error))
    }
  }

  return {
    group,
    update(deltaSeconds, eye) {
      materials.resolution.copy(eye.resolution)
      for (const walker of walkers) updateWalker(walker, deltaSeconds, eye, groundAt)
    },
    dispose() {
      disposed = true
      shadowGeometry.dispose()
      shadowMaterial.dispose()
      for (const walker of walkers) {
        disposeStrips(walker.strips)
        walker.sprite.material.dispose()
        walker.hidden.material.dispose()
      }
    },
  }
}

const viewPosition = new THREE.Vector3()

function updateWalker(walker: Walker, dt: number, eye: Eye, groundAt: (point: Point) => number) {
  const { sprite, hidden, shadow } = walker
  let moving = false
  if (walker.waiting > 0) {
    walker.waiting -= dt
  } else {
    const target = walker.route[walker.leg]
    const dx = target.x - sprite.position.x
    const dz = target.z - sprite.position.z
    const distance = Math.hypot(dx, dz)
    const step = walker.speed * dt
    if (distance <= step) {
      sprite.position.set(target.x, groundAt(target), target.z)
      walker.leg = (walker.leg + 1) % walker.route.length
      walker.waiting = target.stop ? walker.pause : 0
    } else {
      moving = true
      sprite.position.x += (dx / distance) * step
      sprite.position.z += (dz / distance) * step
      sprite.position.y = groundAt({ x: sprite.position.x, z: sprite.position.z })
      // Frente o espalda y espejo según cómo lo ve la cámara, que puede estar girada.
      const seen = screenDirection(eye.heading, { x: dx, z: dz })
      walker.towardCamera = seen.towardCamera
      walker.facingRight = seen.right
    }
  }

  shadow.position.set(sprite.position.x, sprite.position.y + 0.004, sprite.position.z)
  hidden.position.copy(sprite.position)

  const available = new Set(Object.keys(walker.strips) as AnimationName[])
  const choice = chooseAnimation(available, { moving, towardCamera: walker.towardCamera })
  const strip = walker.strips[choice.name]
  if (!strip) return
  if (walker.current !== choice.name) {
    walker.current = choice.name
    walker.frame = 0
    walker.frameClock = 0
    for (const { material } of [sprite, hidden]) {
      material.map = strip.texture
      material.needsUpdate = true
    }
  }
  if (choice.stillFrame) {
    walker.frame = 0
  } else {
    walker.frameClock += dt
    if (walker.frameClock >= FRAME_SECONDS) {
      walker.frameClock = 0
      walker.frame = (walker.frame + 1) % strip.frames
    }
  }
  // Los personajes se dibujan mirando a la izquierda; hacia la derecha se espejan.
  // Se espeja la textura: el sprite ignora una escala negativa.
  const mirrored = walker.facingRight
  strip.texture.repeat.set((mirrored ? -1 : 1) / strip.frames, 1)
  strip.texture.offset.x = (walker.frame + (mirrored ? 1 : 0)) / strip.frames

  const distance = -viewPosition.copy(sprite.position).applyMatrix4(eye.camera.matrixWorldInverse).z
  const projected = distance > 0 ? projectedPixels(SPRITE_HEIGHT, distance, eye.resolution.y, eye.camera.fov) : 0
  const pixels = characterPixels(projected)
  sprite.visible = shadow.visible = pixels > 0
  hidden.visible = pixels > 0 && eye.showHidden
  if (pixels === 0) return
  const height = (SPRITE_HEIGHT * pixels) / projected
  for (const part of [sprite, hidden]) part.scale.set(height * strip.aspect, height, 1)
}

function pixelated<T extends THREE.Texture>(texture: T): T {
  texture.magFilter = THREE.NearestFilter
  // De lejos se usa una versión reducida entera, en vez de saltear píxeles.
  texture.minFilter = THREE.NearestMipmapNearestFilter
  texture.generateMipmaps = true
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

/**
 * Ida y vuelta por dos caminos de la aldea, con la plaza en el medio. Cada uno
 * camina por su lado de la huella, así no van todos en fila.
 */
function roundTrip(walks: readonly (readonly Point[])[], random: Random): RoutePoint[] {
  const side = { x: (random() - 0.5) * 0.05, z: (random() - 0.5) * 0.05 }
  const around = random() * Math.PI * 2
  return walks.flatMap((walk) => {
    const out = walk.map<RoutePoint>((p, i) => ({ x: p.x + side.x, z: p.z + side.z, stop: i === walk.length - 1 }))
    // En la plaza se junta alrededor del fogón, no encima.
    out[0] = { x: walk[0].x + Math.cos(around) * 0.14, z: walk[0].z + Math.sin(around) * 0.14, stop: true }
    return [...out, ...out.slice(1, -1).reverse().map((p) => ({ ...p, stop: false }))]
  })
}

async function loadCharacter(urls: Partial<Record<AnimationName, string>>, outfit: Outfit): Promise<StripSet> {
  const entries = await Promise.all(
    Object.entries(urls).map(async ([name, url]) => {
      const image = await loadImage(url)
      const frames = frameCount(image.width, image.height)
      const texture = pixelated(new THREE.CanvasTexture(dress(image, frames, outfit)))
      const strip: Strip = { texture, frames, aspect: image.width / frames / image.height }
      return [name, strip] as const
    }),
  )
  return Object.fromEntries(entries)
}

function disposeStrips(strips: StripSet) {
  for (const strip of Object.values(strips)) strip.texture.dispose()
}

function pick<T>(list: readonly T[], random: Random): T {
  return list[Math.floor(random() * list.length)]
}

/** Provisorio: una tira de caminata de dos cuadros, quieto y paso. */
function provisionalStrips(random: Random): StripSet {
  const canvas = document.createElement('canvas')
  canvas.width = PROVISIONAL_W * 2
  canvas.height = PROVISIONAL_H
  const ctx = canvas.getContext('2d')!
  const colors = { skin: pick(SKIN, random), hair: pick(HAIR, random), tunic: pick(TUNIC, random), pants: pick(PANTS, random) }
  drawVillager(ctx, 0, colors, false)
  drawVillager(ctx, PROVISIONAL_W, colors, true)
  const texture = pixelated(new THREE.CanvasTexture(canvas))
  return { 'caminar-frente': { texture, frames: 2, aspect: PROVISIONAL_W / PROVISIONAL_H } }
}

function drawVillager(
  ctx: CanvasRenderingContext2D,
  ox: number,
  c: { skin: string; hair: string; tunic: string; pants: string },
  stepping: boolean,
) {
  const px = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color
    ctx.fillRect(ox + x, y, w, h)
  }
  const outline = '#1a1410'
  // Contorno y cabeza
  px(5, 1, 6, 1, outline)
  px(4, 2, 8, 7, outline)
  px(5, 2, 6, 3, c.hair)
  px(5, 5, 6, 3, c.skin)
  px(5, 5, 1, 2, c.hair)
  px(7, 6, 1, 1, outline)
  px(9, 6, 1, 1, outline)
  // Cuerpo y brazos
  px(3, 9, 10, 8, outline)
  px(4, 9, 8, 7, c.tunic)
  px(3, 10, 1, 5, c.skin)
  px(12, 10, 1, 5, c.skin)
  px(4, 15, 8, 1, outline)
  // Piernas
  if (stepping) {
    px(4, 16, 3, 6, outline)
    px(9, 16, 3, 6, outline)
    px(5, 16, 1, 5, c.pants)
    px(10, 16, 1, 5, c.pants)
    px(3, 22, 4, 2, outline)
    px(9, 22, 4, 2, outline)
  } else {
    px(5, 16, 6, 6, outline)
    px(6, 16, 1, 5, c.pants)
    px(9, 16, 1, 5, c.pants)
    px(5, 22, 3, 2, outline)
    px(8, 22, 3, 2, outline)
  }
}
