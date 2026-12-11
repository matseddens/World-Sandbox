import * as THREE from 'three'
import { screenDirection } from '../camera.ts'
import type { Point } from '../../contracts/geometry.ts'
import { createRandom, type Random } from '../../contracts/random.ts'
import { CHARACTER_WORLD_HEIGHT, chooseAnimation, frameCount, type AnimationName } from '../art/catalog.ts'
import { artCatalog, loadImage } from '../art/loader.ts'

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
  /** Mancha oscura en el suelo, como las sombras de personaje de un juego táctico. */
  shadow: THREE.Mesh
  strips: StripSet
  current: AnimationName | null
  route: Point[]
  speed: number
  pause: number
  leg: number
  waiting: number
  frameClock: number
  frame: number
  towardCamera: boolean
  facingRight: boolean
}

export interface Villagers {
  group: THREE.Group
  /** heading: giro de la cámara, para elegir el sprite según cómo se ve el movimiento. */
  update(deltaSeconds: number, heading: number): void
  dispose(): void
}

export function createVillagers(
  count: number,
  walkPoints: readonly Point[],
  seed: number,
  groundAt: (point: Point) => number,
): Villagers {
  const group = new THREE.Group()
  const random = createRandom(seed)
  const walkers: Walker[] = []
  const characterNames = Object.keys(artCatalog.characters).sort()
  let disposed = false
  const shadowGeometry = new THREE.CircleGeometry(SHADOW_RADIUS, 10).rotateX(-Math.PI / 2)
  const shadowMaterial = new THREE.MeshBasicMaterial({ color: 0x1a1208, transparent: true, opacity: 0.4, depthWrite: false })

  for (let i = 0; i < count && walkPoints.length >= 2; i++) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ alphaTest: 0.5 }))
    sprite.center.set(0.5, 0)
    const route = Array.from({ length: 4 }, () => walkPoints[Math.floor(random() * walkPoints.length)])
    sprite.position.set(route[0].x, groundAt(route[0]), route[0].z)
    group.add(sprite)
    const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial)
    shadow.scale.set(1, 1, 0.55)
    shadow.userData.flatShadow = true
    group.add(shadow)
    const walker: Walker = {
      sprite,
      shadow,
      strips: provisionalStrips(random),
      current: null,
      route,
      speed: 0.06 + random() * 0.05,
      pause: 0.6 + random() * 1.6,
      leg: 1,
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
      loadCharacter(artCatalog.characters[name])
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
    update(deltaSeconds, heading) {
      for (const walker of walkers) updateWalker(walker, deltaSeconds, heading, groundAt)
    },
    dispose() {
      disposed = true
      shadowGeometry.dispose()
      shadowMaterial.dispose()
      for (const walker of walkers) {
        disposeStrips(walker.strips)
        walker.sprite.material.dispose()
      }
    },
  }
}

function updateWalker(walker: Walker, dt: number, heading: number, groundAt: (point: Point) => number) {
  const { sprite } = walker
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
      walker.waiting = walker.pause
    } else {
      moving = true
      sprite.position.x += (dx / distance) * step
      sprite.position.z += (dz / distance) * step
      // Sube o baja de escalón al pisar otra casilla.
      sprite.position.y = groundAt({ x: sprite.position.x, z: sprite.position.z })
      // Frente o espalda y espejo según cómo lo ve la cámara, que puede estar girada.
      const seen = screenDirection(heading, { x: dx, z: dz })
      walker.towardCamera = seen.towardCamera
      walker.facingRight = seen.right
    }
  }

  walker.shadow.position.set(sprite.position.x, sprite.position.y + 0.004, sprite.position.z)

  const available = new Set(Object.keys(walker.strips) as AnimationName[])
  const choice = chooseAnimation(available, { moving, towardCamera: walker.towardCamera })
  const strip = walker.strips[choice.name]
  if (!strip) return
  if (walker.current !== choice.name) {
    walker.current = choice.name
    walker.frame = 0
    walker.frameClock = 0
    sprite.material.map = strip.texture
    sprite.material.needsUpdate = true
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
  strip.texture.repeat.set(1 / strip.frames, 1)
  strip.texture.offset.x = walker.frame / strip.frames
  // Los personajes se dibujan mirando a la izquierda; hacia la derecha se espejan.
  const width = SPRITE_HEIGHT * strip.aspect
  sprite.scale.set(walker.facingRight ? -width : width, SPRITE_HEIGHT, 1)
}

function pixelated<T extends THREE.Texture>(texture: T): T {
  texture.magFilter = THREE.NearestFilter
  texture.minFilter = THREE.NearestFilter
  texture.generateMipmaps = false
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

async function loadCharacter(urls: Partial<Record<AnimationName, string>>): Promise<StripSet> {
  const entries = await Promise.all(
    Object.entries(urls).map(async ([name, url]) => {
      const image = await loadImage(url)
      const frames = frameCount(image.width, image.height)
      const texture = pixelated(new THREE.Texture(image))
      texture.needsUpdate = true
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
