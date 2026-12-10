import { describe, expect, it } from 'vitest'
import { buildCatalog, chooseAnimation, frameCount } from './catalog.ts'

describe('buildCatalog', () => {
  const files = {
    '../../assets/texturas/pasto.png': '/a/pasto-123.png',
    '../../assets/texturas/madera-1.png': '/a/madera-1.png',
    '../../assets/personajes/aldeana/caminar-frente.png': '/a/aldeana-cf.png',
    '../../assets/personajes/aldeana/quieto-espalda.png': '/a/aldeana-qe.png',
    '../../assets/personajes/herrero/quieto-frente.png': '/a/herrero-qf.png',
    '../../assets/personajes/aldeana/saltar.png': '/a/aldeana-saltar.png',
    '../../assets/otros/logo.png': '/a/logo.png',
  }

  it('reconoce texturas por nombre de archivo', () => {
    const catalog = buildCatalog(files)
    expect(catalog.textures).toEqual({ pasto: '/a/pasto-123.png', 'madera-1': '/a/madera-1.png' })
  })

  it('agrupa las animaciones de cada personaje e ignora nombres desconocidos', () => {
    const catalog = buildCatalog(files)
    expect(catalog.characters.aldeana).toEqual({
      'caminar-frente': '/a/aldeana-cf.png',
      'quieto-espalda': '/a/aldeana-qe.png',
    })
  })

  it('deja afuera personajes sin caminar-frente, que es la animación mínima', () => {
    const catalog = buildCatalog(files)
    expect(Object.keys(catalog.characters)).toEqual(['aldeana'])
  })

  it('devuelve un catálogo vacío si no hay archivos', () => {
    expect(buildCatalog({})).toEqual({ textures: {}, characters: {} })
  })
})

describe('frameCount', () => {
  it('cuenta cuadros de 32×40 en una tira horizontal', () => {
    expect(frameCount(128, 40)).toBe(4)
    expect(frameCount(32, 40)).toBe(1)
  })

  it('acepta la tira exportada al doble de tamaño', () => {
    expect(frameCount(256, 80)).toBe(4)
  })

  it('nunca devuelve menos de un cuadro', () => {
    expect(frameCount(10, 40)).toBe(1)
  })
})

describe('chooseAnimation', () => {
  const full = new Set(['quieto-frente', 'quieto-espalda', 'caminar-frente', 'caminar-espalda'] as const)

  it('elige la animación exacta si existe', () => {
    expect(chooseAnimation(full, { moving: true, towardCamera: false })).toEqual({ name: 'caminar-espalda', stillFrame: false })
    expect(chooseAnimation(full, { moving: false, towardCamera: true })).toEqual({ name: 'quieto-frente', stillFrame: false })
  })

  it('si falta la espalda usa el frente', () => {
    const front = new Set(['quieto-frente', 'caminar-frente'] as const)
    expect(chooseAnimation(front, { moving: true, towardCamera: false })).toEqual({ name: 'caminar-frente', stillFrame: false })
  })

  it('si falta quieto usa el primer cuadro de caminar', () => {
    const walkOnly = new Set(['caminar-frente'] as const)
    expect(chooseAnimation(walkOnly, { moving: false, towardCamera: true })).toEqual({ name: 'caminar-frente', stillFrame: true })
  })
})
