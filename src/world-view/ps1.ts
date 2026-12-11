import * as THREE from 'three'
import { createRandom, type Random } from '../contracts/random.ts'
import { hex, type PaletteColor } from './art/palette.ts'

/**
 * Resolución vertical: la escena se dibuja a 480 líneas y se agranda sin
 * suavizar. Con 240 la aldea a escala 1:1 no entraba en pantalla (D3).
 */
export const PS1_LINES = 480

/**
 * Ajusta los vértices a una grilla de pantalla gruesa, como el temblor de
 * geometría de PS1. Se aplica a materiales que ya existen.
 */
export function applyVertexSnap<T extends THREE.Material>(material: T): T {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      {
        vec2 grid = vec2(320.0, 240.0);
        vec4 snapped = gl_Position;
        snapped.xy = floor(snapped.xy / snapped.w * grid + 0.5) / grid * snapped.w;
        gl_Position = snapped;
      }`,
    )
  }
  material.customProgramCacheKey = () => 'ps1-snap'
  return material
}

type Painter = (ctx: CanvasRenderingContext2D, size: number, random: Random) => void

/** Textura chica dibujada por código, sin filtrado: los píxeles se ven. */
export function pixelTexture(size: number, seed: number, paint: Painter): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  paint(ctx, size, createRandom(seed))
  const texture = new THREE.CanvasTexture(canvas)
  texture.magFilter = THREE.NearestFilter
  // De cerca, píxeles duros; de lejos, mipmaps para que la textura densa no titile.
  texture.minFilter = THREE.NearestMipmapLinearFilter
  texture.generateMipmaps = true
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

/*
 * Texturas provisorias limpias: color plano de la paleta y pocos detalles
 * puestos a propósito, sin ruido por píxel. A la escala de la aldea el ruido
 * se lee como suciedad (cuadro de referencia, WS-18).
 */

/** Marca de un píxel; la posición sale del azar pero la cantidad es poca. */
function dots(ctx: CanvasRenderingContext2D, size: number, random: Random, count: number, color: PaletteColor, shape: number[][] = [[0, 0]]) {
  ctx.fillStyle = hex(color)
  for (let i = 0; i < count; i++) {
    const x = Math.floor(random() * size)
    const y = Math.floor(random() * size)
    for (const [dx, dy] of shape) ctx.fillRect((x + dx + size) % size, (y + dy + size) % size, 1, 1)
  }
}

const TUFT = [
  [0, 0],
  [-1, -1],
  [1, -1],
]

/** Pasto: verde plano con algunas matas claras y oscuras. */
export const paintGround: Painter = (ctx, size, random) => {
  ctx.fillStyle = hex('grass')
  ctx.fillRect(0, 0, size, size)
  dots(ctx, size, random, 5, 'grassDark', TUFT)
  dots(ctx, size, random, 4, 'grassLight', TUFT)
}

/** Camino de tierra apisonada con alguna piedrita. */
export const paintPath: Painter = (ctx, size, random) => {
  ctx.fillStyle = hex('dirt')
  ctx.fillRect(0, 0, size, size)
  dots(ctx, size, random, 6, 'dirtDark', [
    [0, 0],
    [1, 0],
  ])
  dots(ctx, size, random, 5, 'dirtLight')
}

/** Campo de trigo: hileras doradas con el surco oscuro entre medio. De lejos se lee dorado. */
export const paintField: Painter = (ctx, size) => {
  for (let y = 0; y < size; y++) {
    const row = y % 4
    ctx.fillStyle = hex(row === 3 ? 'wheatDark' : 'wheat')
    ctx.fillRect(0, y, size, 1)
  }
}

/** Tierra de los desniveles: dos vetas horizontales y alguna piedra. */
export const paintEarth: Painter = (ctx, size, random) => {
  ctx.fillStyle = hex('earth')
  ctx.fillRect(0, 0, size, size)
  ctx.fillStyle = hex('earthDark')
  for (let y = 5; y < size; y += 11) ctx.fillRect(0, y, size, 2)
  dots(ctx, size, random, 4, 'stone', [
    [0, 0],
    [1, 0],
  ])
}

/** Revoque claro con entramado de madera; la variante cambia el dibujo. */
export function paintPlanks(variant: number): Painter {
  return (ctx, size) => {
    ctx.fillStyle = hex(variant === 1 ? 'wood' : 'plaster')
    ctx.fillRect(0, 0, size, size)
    ctx.fillStyle = hex(variant === 1 ? 'earth' : 'wood')
    if (variant === 1) {
      // Tablones: junta cada 4 píxeles.
      for (let y = 0; y < size; y += 4) ctx.fillRect(0, y, size, 1)
    } else {
      // Vigas: marco y una diagonal o una cruz según la variante.
      ctx.fillRect(0, 0, size, 2)
      ctx.fillRect(0, 0, 2, size)
      for (let i = 0; i < size; i++) {
        ctx.fillRect(i, i, 2, 1)
        if (variant === 2) ctx.fillRect(size - 1 - i, i, 2, 1)
      }
    }
  }
}

/** Tejas en hileras, con el borde de cada hilera más oscuro. */
export function paintRoof(variant: number): Painter {
  const base: PaletteColor = (['roofRed', 'roofSlate', 'roofOrange'] as const)[variant % 3]
  return (ctx, size) => {
    ctx.fillStyle = hex(base)
    ctx.fillRect(0, 0, size, size)
    ctx.fillStyle = hex('ink')
    ctx.globalAlpha = 0.35
    for (let y = 3; y < size; y += 4) ctx.fillRect(0, y, size, 1)
    for (let y = 0; y < size; y += 4) {
      for (let x = (y / 4) % 2 === 0 ? 0 : 4; x < size; x += 8) ctx.fillRect(x, y, 1, 3)
    }
    ctx.globalAlpha = 1
  }
}

/** Piedra para el muro: bloques planos con junta oscura. */
export const paintStone: Painter = (ctx, size) => {
  ctx.fillStyle = hex('stone')
  ctx.fillRect(0, 0, size, size)
  ctx.fillStyle = hex('earthDark')
  for (let y = 0; y < size; y += 4) {
    ctx.fillRect(0, y, size, 1)
    for (let x = (y / 4) % 2 === 0 ? 0 : 4; x < size; x += 8) ctx.fillRect(x, y, 1, 4)
  }
}

/** Follaje: color plano con racimos más claros. El tono final lo da cada árbol. */
export const paintLeaves: Painter = (ctx, size, random) => {
  ctx.fillStyle = '#d8d8d8'
  ctx.fillRect(0, 0, size, size)
  dots(ctx, size, random, 6, 'plaster', [
    [0, 0],
    [1, 0],
    [0, 1],
  ])
  ctx.fillStyle = '#a0a0a0'
  ctx.globalAlpha = 1
  dots(ctx, size, random, 4, 'stone')
}
