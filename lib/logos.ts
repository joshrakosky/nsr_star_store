/** Product logo choices shown on the catalog modal.
 * Labels are placeholders until final Northstar / FTF / WTS art is ready.
 */
export const PRODUCT_LOGO_OPTIONS = ['Northstar', 'FTF', 'WTS'] as const

export type ProductLogo = (typeof PRODUCT_LOGO_OPTIONS)[number]

export function isProductLogo(value: unknown): value is ProductLogo {
  return typeof value === 'string' && (PRODUCT_LOGO_OPTIONS as readonly string[]).includes(value)
}
