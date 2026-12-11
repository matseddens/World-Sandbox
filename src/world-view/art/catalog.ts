/**
 * Catálogo de recursos dibujados (PNG exportados de Piskel). Se arma con la
 * lista de archivos que hay en src/assets: si un recurso existe se usa, y si
 * no, el motor sigue con su versión provisoria. Ver docs/RECURSOS.md.
 */

/** Tamaño de un cuadro de personaje en Piskel, en píxeles. */
export const CHARACTER_FRAME = { width: 32, height: 40 } as const

/** Alto en el mundo de un cuadro de personaje completo. */
export const CHARACTER_WORLD_HEIGHT = 0.11

/**
 * Píxeles de dibujo por unidad de mundo. Texturas y sprites comparten esta
 * densidad, así un píxel del pasto mide lo mismo que uno del aldeano.
 */
export const TEXELS_PER_UNIT = CHARACTER_FRAME.height / CHARACTER_WORLD_HEIGHT

/** Cuántas veces se repite por unidad de mundo una textura de cierto lado. */
export function repeatsPerUnit(textureSize: number): number {
  return TEXELS_PER_UNIT / textureSize
}

export const ANIMATIONS = ['quieto-frente', 'quieto-espalda', 'caminar-frente', 'caminar-espalda'] as const
export type AnimationName = (typeof ANIMATIONS)[number]

/** Animación sin la cual un personaje no se usa. */
const REQUIRED_ANIMATION: AnimationName = 'caminar-frente'

export interface ArtCatalog {
  /** Nombre de textura (sin .png) → URL. */
  textures: Record<string, string>
  /** Nombre de personaje → animaciones disponibles → URL. */
  characters: Record<string, Partial<Record<AnimationName, string>>>
}

const isAnimation = (name: string): name is AnimationName => (ANIMATIONS as readonly string[]).includes(name)

/** Recibe rutas de archivo (terminadas en assets/...) y sus URLs servidas. */
export function buildCatalog(files: Record<string, string>): ArtCatalog {
  const catalog: ArtCatalog = { textures: {}, characters: {} }
  for (const [path, url] of Object.entries(files)) {
    const relative = path.replace(/^.*assets\//, '').replace(/\.png$/i, '')
    const parts = relative.split('/')
    if (parts[0] === 'texturas' && parts.length === 2) {
      catalog.textures[parts[1]] = url
    } else if (parts[0] === 'personajes' && parts.length === 3 && isAnimation(parts[2])) {
      ;(catalog.characters[parts[1]] ??= {})[parts[2]] = url
    }
  }
  for (const [name, animations] of Object.entries(catalog.characters)) {
    if (!animations[REQUIRED_ANIMATION]) delete catalog.characters[name]
  }
  return catalog
}

/**
 * Cuadros en una tira horizontal. El alto de la imagen fija la escala, así una
 * tira exportada al doble de tamaño se lee igual.
 */
export function frameCount(imageWidth: number, imageHeight: number): number {
  const frameWidth = (CHARACTER_FRAME.width * imageHeight) / CHARACTER_FRAME.height
  return Math.max(1, Math.round(imageWidth / frameWidth))
}

export interface AnimationChoice {
  name: AnimationName
  /** Mostrar solo el primer cuadro: se usa caminar porque falta quieto. */
  stillFrame: boolean
}

/** Elige la animación según lo que hace el personaje y lo que está dibujado. */
export function chooseAnimation(
  available: ReadonlySet<AnimationName>,
  state: { moving: boolean; towardCamera: boolean },
): AnimationChoice {
  const action = state.moving ? 'caminar' : 'quieto'
  const facing = state.towardCamera ? 'frente' : 'espalda'
  const candidates: AnimationName[] = [`${action}-${facing}`, `${action}-frente`]
  for (const name of candidates) if (available.has(name)) return { name, stillFrame: false }
  if (!state.moving) {
    for (const name of [`caminar-${facing}`, 'caminar-frente'] as const) {
      if (available.has(name)) return { name, stillFrame: true }
    }
  }
  return { name: REQUIRED_ANIMATION, stillFrame: !state.moving }
}
