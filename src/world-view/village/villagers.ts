import * as THREE from 'three'
import type { Point } from '../../contracts/geometry.ts'
import { createRandom, type Random } from '../../contracts/random.ts'
import { LAND_HEIGHT } from '../terrain.ts'

/**
 * Habitantes provisorios: sprites de 16×24 píxeles dibujados por código, con dos
 * cuadros de caminata. Se reemplazan por los sprites definitivos sin tocar la
 * lógica: alcanza con cambiar la textura.
 */
const FRAME_W = 16
const FRAME_H = 24
const SPRITE_HEIGHT = 0.11
const STEP_SECONDS = 0.22

const SKIN = ['#e0b48a', '#c68e62', '#8d5a3b', '#f0c8a0']
const HAIR = ['#2b1d14', '#6b3a1e', '#c9a04a', '#7a7a7a', '#a33a1e']
const TUNIC = ['#3d5a80', '#8c3b2e', '#4f6b3a', '#7a5c8a', '#b08a3e', '#2f5d5d']
const PANTS = ['#3a2f28', '#4a4a52', '#5c4630']

interface Walker {
  sprite: THREE.Sprite
  texture: THREE.CanvasTexture
  route: Point[]
  speed: number
  pause: number
  leg: number
  waiting: number
  stepClock: number
  frame: number
}

export interface Villagers {
  group: THREE.Group
  update(deltaSeconds: number): void
}

export function createVillagers(count: number, walkPoints: readonly Point[], seed: number): Villagers {
  const group = new THREE.Group()
  const random = createRandom(seed)
  const walkers: Walker[] = []

  for (let i = 0; i < count && walkPoints.length >= 2; i++) {
    const texture = villagerTexture(random)
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, alphaTest: 0.5 }))
    sprite.center.set(0.5, 0)
    sprite.scale.set((SPRITE_HEIGHT * FRAME_W) / FRAME_H, SPRITE_HEIGHT, 1)
    const route = Array.from({ length: 4 }, () => walkPoints[Math.floor(random() * walkPoints.length)])
    sprite.position.set(route[0].x, LAND_HEIGHT, route[0].z)
    group.add(sprite)
    walkers.push({
      sprite,
      texture,
      route,
      speed: 0.06 + random() * 0.05,
      pause: 0.6 + random() * 1.6,
      leg: 1,
      waiting: random() * 2,
      stepClock: 0,
      frame: 0,
    })
  }

  return {
    group,
    update(deltaSeconds) {
      for (const walker of walkers) updateWalker(walker, deltaSeconds)
    },
  }
}

function updateWalker(walker: Walker, dt: number) {
  const { sprite } = walker
  if (walker.waiting > 0) {
    walker.waiting -= dt
    setFrame(walker, 0)
    return
  }
  const target = walker.route[walker.leg]
  const dx = target.x - sprite.position.x
  const dz = target.z - sprite.position.z
  const distance = Math.hypot(dx, dz)
  const step = walker.speed * dt
  if (distance <= step) {
    sprite.position.set(target.x, LAND_HEIGHT, target.z)
    walker.leg = (walker.leg + 1) % walker.route.length
    walker.waiting = walker.pause
    return
  }
  sprite.position.x += (dx / distance) * step
  sprite.position.z += (dz / distance) * step
  // Mira hacia donde camina: el sprite se espeja cuando va hacia el oeste.
  const width = Math.abs(sprite.scale.x)
  sprite.scale.x = dx < 0 ? -width : width
  walker.stepClock += dt
  if (walker.stepClock >= STEP_SECONDS) {
    walker.stepClock = 0
    setFrame(walker, walker.frame === 0 ? 1 : 0)
  }
}

function setFrame(walker: Walker, frame: number) {
  walker.frame = frame
  walker.texture.offset.x = frame * 0.5
}

function pick<T>(list: readonly T[], random: Random): T {
  return list[Math.floor(random() * list.length)]
}

/** Dos cuadros lado a lado: quieto y paso. */
function villagerTexture(random: Random): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = FRAME_W * 2
  canvas.height = FRAME_H
  const ctx = canvas.getContext('2d')!
  const colors = { skin: pick(SKIN, random), hair: pick(HAIR, random), tunic: pick(TUNIC, random), pants: pick(PANTS, random) }
  drawVillager(ctx, 0, colors, false)
  drawVillager(ctx, FRAME_W, colors, true)

  const texture = new THREE.CanvasTexture(canvas)
  texture.magFilter = THREE.NearestFilter
  texture.minFilter = THREE.NearestFilter
  texture.generateMipmaps = false
  texture.colorSpace = THREE.SRGBColorSpace
  texture.repeat.set(0.5, 1)
  return texture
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
