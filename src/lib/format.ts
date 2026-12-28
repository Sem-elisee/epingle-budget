export const CURRENCIES = [
  { code: 'EUR', label: 'Euro (€)' },
  { code: 'XOF', label: 'Franc CFA, UEMOA (FCFA)' },
  { code: 'XAF', label: 'Franc CFA, CEMAC (FCFA)' },
  { code: 'USD', label: 'Dollar américain ($)' },
  { code: 'CAD', label: 'Dollar canadien ($ CA)' },
  { code: 'CHF', label: 'Franc suisse (CHF)' },
  { code: 'GBP', label: 'Livre sterling (£)' },
  { code: 'MAD', label: 'Dirham marocain (MAD)' },
  { code: 'TND', label: 'Dinar tunisien (TND)' },
  { code: 'DZD', label: 'Dinar algérien (DZD)' },
  { code: 'GNF', label: 'Franc guinéen (GNF)' },
]

/** Montant en centièmes vers texte. Les centimes nuls sont masqués. */
export function money(cents: number, currency: string, opts: { round?: boolean; sign?: boolean } = {}) {
  const noDecimals = WHOLE.includes(currency) || opts.round || cents % 100 === 0
  const value = noDecimals ? Math.round(cents / 100) : cents / 100
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency,
    currencyDisplay: 'symbol',
    minimumFractionDigits: noDecimals ? 0 : 2,
    maximumFractionDigits: noDecimals ? 0 : 2,
    signDisplay: opts.sign ? 'exceptZero' : 'negative',
  })
    .format(value)
    .replace(/F\s?CFA/, 'FCFA')
}

export function compact(cents: number) {
  return new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 }).format(cents / 100)
}

const WHOLE = ['XOF', 'XAF', 'GNF']

/**
 * Accepte « 12,50 », « 1 200 » ou « 12.5 ». Renvoie null si illisible, négatif ou ambigu.
 * « 150.000 » vaut 150 000 dans une monnaie sans centimes ; ailleurs, il est refusé.
 */
export function parseMoney(text: string, currency = 'EUR'): number | null {
  let clean = text.replace(/[\s\u00a0\u202f']/g, '')
  if (WHOLE.includes(currency) && /^\d{1,3}([.,]\d{3})+$/.test(clean)) clean = clean.replace(/[.,]/g, '')
  clean = clean.replace(',', '.')
  if (!/^(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(clean)) return null
  const cents = Math.round(Number(clean) * 100)
  return Number.isSafeInteger(cents) && cents <= 1e14 ? cents : null
}

export const toInput = (cents: number) =>
  cents === 0 ? '' : (cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2)).replace('.', ',')

/** Couleur d'un montant : vert s'il entre, rouge s'il sort. Le signe reste affiché à côté. */
export const tone = (n: number) => (n > 0 ? 'text-gain' : n < 0 ? 'text-loss' : '')
