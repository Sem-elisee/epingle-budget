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
  /** Argent reçu d'un budget ou d'une envie supprimés : s'ajoute au reste de ce mois seulement. Le plafond, lui, ne change pas. */
  extra?: { month: string; amount: number }
}

export interface Tx {
  id: string
  type: TxType
  amount: number
  categoryId: string
  date: string // AAAA-MM-JJ
  note: string
  recurringId?: string
  /** Mois (AAAA-MM) où ce revenu compte, s'il n'est pas celui de `date` : un salaire de décembre reçu en janvier. */
  month?: string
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
  /** Revenu dont la date varie : rien ne s'enregistre avant que la personne dise l'avoir reçu. */
  wait?: true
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

/** Crédit ou dette. `owe` : je dois. `lent` : on me doit. */
export interface Loan {
  id: string
  name: string
  way: 'owe' | 'lent'
  /** Tout ce qui est à rembourser, intérêts compris. */
  total: number
  /** Jour où le suivi commence. Aucune mensualité n'est attendue avant. */
  start: string
  deadline?: string
  monthly?: number
  /** Jour de la mensualité ; absent : à la fin du mois. */
  day?: number
  /** Argent emprunté ou prêté, compté dans le mois de `start`. Absent : ne compte pas. */
  moved?: number
  payments: Deposit[]
  /** Retiré du tableau, gardé pour que les mois passés restent justes. */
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
  /** Absent plutôt que vide : une copie sans crédit reste lisible par les versions d'avant 1.14. */
  loans?: Loan[]
  /** Corrections du reste : l'écart entre l'argent réel et le calcul, positif ou négatif. Une par jour au plus. */
  fixes?: Deposit[]
  /** Faux : ce qui reste à la fin d'un mois ne passe pas au suivant. Absent : il passe. */
  carry?: false
}
