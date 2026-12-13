/** Completa los huecos `{así}` de un texto del escenario. */
export function fillText(template: string, slots: Record<string, string | number>): string {
  return template.replace(/\{([^{}]*)\}/g, (hole, key: string) => (Object.hasOwn(slots, key) ? String(slots[key]) : hole))
}
