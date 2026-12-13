import type { Random } from '../../contracts/random.ts'
import { CHARACTER_FRAME } from '../art/catalog.ts'

/**
 * Vestuario: de un mismo dibujo salen personas distintas. Cambia los colores
 * de camisa, pelo y pantalón, y suma una prenda o una carga que cambia la
 * silueta. Es un recurso mientras haya pocos personajes dibujados.
 */
export interface Outfit {
  shirt: string
  hair: string
  pants: string
  gear: Gear
}

type Gear = 'nada' | 'sombrero' | 'capucha' | 'atado' | 'canasto'
const GEARS: readonly Gear[] = ['nada', 'sombrero', 'capucha', 'atado', 'canasto']

const HAIRS = ['#5b3c37', '#2e262b', '#a8793f', '#8f8a86', '#8a3f2a']
const PANTS = ['#53596a', '#5c4a3c', '#6a6248', '#3f4a4a']
const SHIRTS = ['#8a7a5c', '#6c7a5a', '#b8a47c', '#7c5a50']

/** Colores del dibujo original que se reemplazan, de la luz a la sombra. */
const SOURCE = {
  shirt: ['#a56350', '#a75c48', '#743c3d'],
  hair: ['#9d6650', '#82513b', '#5b3c37'],
  pants: ['#747889', '#53596a', '#3b4052'],
}
const SHADES = [1.18, 1, 0.68]

export function createOutfit(tribeColor: string, random: Random): Outfit {
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)]
  // La mitad lleva el color del pueblo: se reconoce de quién es un grupo.
  return { shirt: random() < 0.55 ? tribeColor : pick(SHIRTS), hair: pick(HAIRS), pants: pick(PANTS), gear: pick(GEARS) }
}

type Rgb = [number, number, number]
const rgb = (color: string): Rgb => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)) as Rgb
const key = (r: number, g: number, b: number) => (r << 16) | (g << 8) | b

export function dress(image: HTMLImageElement, frames: number, outfit: Outfit): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = image.width
  canvas.height = image.height
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(image, 0, 0)
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const swaps = new Map<number, Rgb>()
  for (const part of ['shirt', 'hair', 'pants'] as const) {
    const base = rgb(outfit[part])
    SOURCE[part].forEach((from, i) => swaps.set(key(...rgb(from)), base.map((v) => Math.min(255, Math.round(v * SHADES[i]))) as Rgb))
  }
  const { data } = pixels
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue
    const to = swaps.get(key(data[i], data[i + 1], data[i + 2]))
    if (to) data.set(to, i)
  }
  ctx.putImageData(pixels, 0, 0)

  const unit = image.height / CHARACTER_FRAME.height
  const frameWidth = image.width / frames
  for (let f = 0; f < frames; f++) {
    // La cabeza sube un píxel en el último cuadro de la caminata.
    drawGear(ctx, outfit, unit, f * frameWidth, topOf(data, canvas.width, f * frameWidth, frameWidth) / unit)
  }
  return canvas
}

/** Primera fila con algo dibujado en un cuadro. */
function topOf(data: Uint8ClampedArray, width: number, x0: number, frameWidth: number): number {
  for (let y = 0; y * width * 4 < data.length; y++) {
    for (let x = x0; x < x0 + frameWidth; x++) if (data[(y * width + x) * 4 + 3] > 0) return y
  }
  return 0
}

/** Prendas y cargas, en píxeles del cuadro de 32 × 40 con el personaje mirando a la izquierda. */
function drawGear(ctx: CanvasRenderingContext2D, outfit: Outfit, unit: number, ox: number, top: number) {
  const px = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color
    ctx.fillRect(ox + x * unit, (top + y) * unit, w * unit, h * unit)
  }
  const INK = '#302830'
  if (outfit.gear === 'sombrero') {
    px(6, 3, 21, 3, INK)
    px(7, 4, 19, 1, '#d0b182')
    px(11, -1, 11, 4, INK)
    px(12, 0, 9, 3, '#b58f52')
    px(12, 2, 9, 1, '#7c6040')
  } else if (outfit.gear === 'capucha') {
    px(10, 0, 14, 2, INK)
    px(11, 1, 13, 4, outfit.shirt)
    px(18, 3, 6, 9, outfit.shirt)
    px(24, 2, 1, 11, INK)
    px(19, 5, 1, 7, INK)
  } else if (outfit.gear === 'atado') {
    // Leña a la espalda.
    px(22, 8, 8, 12, INK)
    for (let i = 0; i < 4; i++) px(23, 9 + i * 3, 6, 2, i % 2 ? '#7c6040' : '#9a7350')
    px(25, 8, 1, 12, '#d9cdb0')
  } else if (outfit.gear === 'canasto') {
    px(9, -5, 15, 6, INK)
    px(10, -4, 13, 4, '#b58f52')
    px(10, -2, 13, 1, '#7c6040')
    px(11, -5, 10, 2, '#a14f35')
    px(14, -5, 3, 1, '#d8ac4e')
  }
}
