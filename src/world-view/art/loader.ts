import * as THREE from 'three'
import { buildCatalog } from './catalog.ts'

// Vite lista en compilación los PNG que existen en src/assets; agregar uno
// alcanza para que el juego lo use, sin tocar código.
const files = import.meta.glob('../../assets/**/*.png', { eager: true, query: '?url', import: 'default' }) as Record<
  string,
  string
>

export const artCatalog = buildCatalog(files)

const images = new Map<string, Promise<HTMLImageElement>>()

export function loadImage(url: string): Promise<HTMLImageElement> {
  let pending = images.get(url)
  if (!pending) {
    pending = new Promise((resolve, reject) => {
      const image = new Image()
      image.onload = () => resolve(image)
      image.onerror = () => reject(new Error(`No se pudo cargar ${url}`))
      image.src = url
    })
    images.set(url, pending)
  }
  return pending
}

/**
 * Si hay una textura dibujada con ese nombre, reemplaza la imagen de la
 * textura provisoria cuando termina de cargar. Conserva filtros y repetición.
 */
export function withArt<T extends THREE.Texture>(texture: T, name: string): T {
  const url = artCatalog.textures[name]
  if (url) {
    loadImage(url)
      .then((image) => {
        texture.image = image
        texture.needsUpdate = true
      })
      .catch((error: unknown) => console.warn(error))
  }
  return texture
}
