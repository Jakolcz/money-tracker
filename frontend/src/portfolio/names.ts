import type { LineType } from './api.ts'

/** In the order in which the API sends them. */
export const typeNames: Record<LineType, string> = {
  STOCKS: 'Akcie',
  CRYPTO: 'Krypto',
  REAL_ESTATE: 'Nemovitosti',
  CASH: 'Cash',
  BONDS: 'Dluhopisy',
}
