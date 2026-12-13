/**
 * Paleta del mundo al atardecer: verdes apagados, tierra y madera cálidas,
 * sombras hacia el violeta. Las texturas provisorias se pintan solo con estos
 * colores, y la guía de recursos le pide lo mismo a los dibujos.
 */
export const PALETTE = {
  grassDark: 0x41603f,
  grass: 0x64824a,
  grassLight: 0x8b9c58,
  grassDry: 0xa9a062,
  forestFloor: 0x35503f,
  leafDark: 0x2b4a41,
  leaf: 0x426848,
  leafLight: 0x6d8448,
  dirtDark: 0x8d6a4a,
  dirt: 0xb48f63,
  dirtLight: 0xd0b182,
  sand: 0xd6bd8e,
  earthDark: 0x4f3a30,
  earth: 0x7a5a42,
  wheat: 0xd8ac4e,
  wheatDark: 0x8f6f35,
  wood: 0x9a7350,
  woodDark: 0x5e4436,
  plaster: 0xd9cdb0,
  thatch: 0xb9a27a,
  thatchDark: 0x97805c,
  roofRed: 0xa14f35,
  roofOrange: 0xc57f42,
  stone: 0x9a8f86,
  stoneDark: 0x665d60,
  rock: 0x857b80,
  rockDark: 0x554e5c,
  rockLight: 0xb5a8a2,
  snow: 0xe6dcd6,
  ink: 0x2a2228,
  water: 0x2f6a80,
  waterDeep: 0x1d4560,
  waterLight: 0x6fa6a6,
  foam: 0xe4ddcb,
  haze: 0xd3a68c,
  skyHigh: 0x44647c,
  skyMid: 0x8b93a0,
  skyGlow: 0xeec08e,
} as const

export type PaletteColor = keyof typeof PALETTE

export const hex = (color: PaletteColor): string => `#${PALETTE[color].toString(16).padStart(6, '0')}`
