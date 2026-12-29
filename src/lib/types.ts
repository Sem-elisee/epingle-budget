export type Scene =
  | 'courses' | 'maison' | 'transport' | 'resto' | 'loisirs' | 'sante'
  | 'shopping' | 'abos' | 'voyage' | 'cadeau' | 'etudes' | 'autre' | 'salaire'
  | 'epargne' | 'eglise' | 'mosquee' | 'don' | 'enfants' | 'animaux' | 'sport' | 'telephone' | 'energie' | 'eau'
  | 'beaute' | 'vetements' | 'voiture' | 'carburant' | 'banque' | 'mariage' | 'urgence' | 'cafe' | 'travaux' | 'musique'

export type Tint = 'rose' | 'citron' | 'pistache' | 'ciel' | 'lilas' | 'orange' | 'violet' | 'rouge' | 'marine' | 'sable'

export type TxType = 'expense' | 'income'

/** Tous les montants sont des entiers en centièmes de l'unité monétaire. */
export interface Category {
  id: string
  name: string
  scene: Scene
  tint: Tint
  type: TxType
  budget: number
}

export interface Tx {
  id: string
  type: TxType
  amount: number
  categoryId: string
  date: string // AAAA-MM-JJ
  note: string
  recurringId?: string
}

export interface Recurring {
  id: string
  type: TxType
  amount: number
  categoryId: string
  note: string
  day: number
  /** Prochain mois (AAAA-MM) à enregistrer. */
  nextMonth: string
}

export interface Deposit { id: string; amount: number; date: string }

export interface Goal {
  id: string
  name: string
  target: number
  scene: Scene
  tint: Tint
  photo?: string
  deadline?: string
  deposits: Deposit[]
  /** Retirée du tableau, gardée pour que les mois passés restent justes. */
  done?: boolean
}

export type Theme = 'auto' | 'light' | 'dark'

export interface Data {
  ready: boolean
  name: string
  /** Photo de profil, carrée et réduite, en data URL. */
  avatar?: string
  currency: string
  theme: Theme
  categories: Category[]
  txs: Tx[]
  recurring: Recurring[]
  goals: Goal[]
}
