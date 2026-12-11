import * as THREE from 'three'
import { createRandom, type Random } from '../contracts/random.ts'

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

function shade(hex: number, amount: number): string {
  const color = new THREE.Color(hex)
  color.offsetHSL(0, 0, amount)
  return `#${color.getHexString()}`
}

/** Pasto y tierra con ruido. */
export const paintGround: Painter = (ctx, size, random) => {
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = random()
      ctx.fillStyle = r < 0.08 ? shade(0x8a7a4a, -0.06) : shade(0x7f8f4c, (r - 0.5) * 0.08)
      ctx.fillRect(x, y, 1, 1)
    }
  }
}

/** Tierra de los desniveles: vetas horizontales con alguna piedra. */
export const paintEarth: Painter = (ctx, size, random) => {
  for (let y = 0; y < size; y++) {
    const band = Math.sin(y * 0.9) * 0.04
    for (let x = 0; x < size; x++) {
      const r = random()
      ctx.fillStyle = r < 0.05 ? shade(0x8a8478, (r - 0.025) * 2) : shade(0x6e5236, band + (r - 0.5) * 0.08)
      ctx.fillRect(x, y, 1, 1)
    }
  }
}

/** Tablones horizontales para las paredes; la variante cambia el tono. */
export function paintPlanks(variant: number): Painter {
  const base = [0x9c7a52, 0xb59a70, 0x8a6a4a][variant % 3]
  return (ctx, size, random) => {
    const plank = 4
    for (let y = 0; y < size; y++) {
      const row = Math.floor(y / plank)
      for (let x = 0; x < size; x++) {
        const seam = y % plank === 0 || (x + row * 7) % 16 === 0
        ctx.fillStyle = seam ? shade(base, -0.18) : shade(base, (random() - 0.5) * 0.08)
        ctx.fillRect(x, y, 1, 1)
      }
    }
  }
}

/** Tejas en hileras escalonadas. */
export function paintRoof(variant: number): Painter {
  const base = [0x9a4a32, 0x6e5a48, 0xa8643a][variant % 3]
  return (ctx, size, random) => {
    const tile = 4
    for (let y = 0; y < size; y++) {
      const row = Math.floor(y / tile)
      for (let x = 0; x < size; x++) {
        const edge = y % tile === tile - 1 || (x + (row % 2) * 2) % tile === 0
        ctx.fillStyle = edge ? shade(base, -0.15) : shade(base, (random() - 0.5) * 0.1)
        ctx.fillRect(x, y, 1, 1)
      }
    }
  }
}

/** Piedra para el muro. */
export const paintStone: Painter = (ctx, size, random) => {
  const brickH = 4
  const brickW = 8
  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / brickH)
    for (let x = 0; x < size; x++) {
      const mortar = y % brickH === 0 || (x + (row % 2) * (brickW / 2)) % brickW === 0
      ctx.fillStyle = mortar ? '#4a443c' : shade(0x7a7064, (random() - 0.5) * 0.1)
      ctx.fillRect(x, y, 1, 1)
    }
  }
}

/** Follaje para las copas de los árboles. */
export const paintLeaves: Painter = (ctx, size, random) => {
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      ctx.fillStyle = shade(0x3f6a3a, (random() - 0.5) * 0.14)
      ctx.fillRect(x, y, 1, 1)
    }
  }
}
