/**
 * Paleta del cuadro de referencia (WS-18): pocos colores, saturados y que
 * combinan entre sí. Las texturas provisorias se pintan solo con estos, y la
 * guía de recursos le pide lo mismo a los dibujos.
 */
export const PALETTE = {
  grassDark: 0x3f7a3a,
  grass: 0x5e9e44,
  grassLight: 0x8cc35a,
  leafDark: 0x2c5a34,
  leaf: 0x467f3c,
  dirtDark: 0x9a7448,
  dirt: 0xc9a46a,
  dirtLight: 0xe4cc94,
  earthDark: 0x5c3e28,
  earth: 0x7d5838,
  wheat: 0xe2b84a,
  wheatDark: 0xa8822e,
  wood: 0xb08858,
  plaster: 0xe8dcc0,
  roofRed: 0xb4502f,
  roofOrange: 0xd88a3c,
  roofSlate: 0x5f6b8a,
  stone: 0x9c968a,
  ink: 0x2a2018,
  water: 0x3b7fa8,
  haze: 0xbcd6e2,
} as const

export type PaletteColor = keyof typeof PALETTE

export const hex = (color: PaletteColor): string => `#${PALETTE[color].toString(16).padStart(6, '0')}`
