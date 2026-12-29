import { fold } from './journal'
import type { Scene, Tint } from './types'

/** Les clés « rose » et « lilas » restent : elles sont dans les données déjà enregistrées. bg : aplat, a : accent, d : encre profonde assortie. */
export const TINTS: Record<Tint, { label: string; bg: string; a: string; d: string }> = {
  rose: { label: 'Turquoise', bg: '#9ADFD6', a: '#17988C', d: '#0B4A47' },
  citron: { label: 'Citron', bg: '#FFDD55', a: '#FF9A1F', d: '#7A3E00' },
  pistache: { label: 'Pistache', bg: '#BFE38A', a: '#4FA04A', d: '#174A30' },
  ciel: { label: 'Ciel', bg: '#A5D0FF', a: '#3F78EC', d: '#14348A' },
  lilas: { label: 'Ardoise', bg: '#B8C1CD', a: '#55708F', d: '#1F3350' },
  orange: { label: 'Orange', bg: '#FFB27A', a: '#E8650F', d: '#6E2F06' },
  violet: { label: 'Violet', bg: '#CDBDF7', a: '#7B4FD8', d: '#33206B' },
  rouge: { label: 'Rouge', bg: '#EA6552', a: '#A81B17', d: '#43080A' },
  marine: { label: 'Bleu marine', bg: '#7F9CCB', a: '#2C5290', d: '#0E2148' },
  sable: { label: 'Sable', bg: '#E9D6B4', a: '#B5823F', d: '#573A18' },
}

/** Dans l'ordre du choix : la vie courante d'abord, les images générales à la fin. */
export const SCENES: Record<Scene, string> = {
  epargne: 'Épargne', maison: 'Maison', courses: 'Courses', resto: 'Resto', cafe: 'Café', transport: 'Transport', voiture: 'Voiture',
  carburant: 'Carburant', energie: 'Électricité', eau: 'Eau', telephone: 'Téléphone', abos: 'Écran', sante: 'Santé', enfants: 'Enfants',
  etudes: 'Études', eglise: 'Église', mosquee: 'Mosquée', don: 'Don', mariage: 'Mariage', cadeau: 'Cadeau', animaux: 'Animaux',
  sport: 'Sport', musique: 'Musique', loisirs: 'Fête', voyage: 'Voyage', shopping: 'Shopping', vetements: 'Habits', beaute: 'Beauté',
  travaux: 'Travaux', banque: 'Banque', urgence: 'Imprévus', salaire: 'Pousse', autre: 'Formes',
}

/** Débuts de mots, sans accents. Le premier qui correspond l'emporte : le plus précis avant le plus général. */
const HINTS: [Scene, RegExp][] = ([
  ['eglise', 'eglise|dime|offrande|culte|paroisse|messe|temple|chorale'],
  ['mosquee', 'mosquee|zakat|sadaqa|ramadan|aid|hajj|omra|tabaski'],
  ['don', 'don|dons|charite|solidarite|aide|association'],
  ['urgence', 'urgence|imprevu|assurance|securite|secours'],
  ['epargne', 'epargne|economie|tirelire|cote|tontine|investissement'],
  ['banque', 'banque|credit|dette|pret|impot|taxe|remboursement|frais'],
  ['mariage', 'mariage|noces|dot|fiancailles'],
  ['enfants', 'enfant|bebe|creche|couche|jouet|garde|famille|fils|fille'],
  ['animaux', 'animal|animaux|chat|chien|croquette|veterinaire'],
  ['etudes', 'etude|ecole|scolarite|universite|formation|livre|cours|fourniture'],
  ['carburant', 'carburant|essence|gasoil|gazole|diesel|plein'],
  ['voiture', 'voiture|auto|garage|moto|parking|peage|vidange'],
  ['transport', 'transport|taxi|bus|metro|train|tram'],
  ['energie', 'electricite|courant|energie|gaz|lumiere|chauffage'],
  ['telephone', 'telephone|mobile|forfait|internet|wifi|recharge'],
  ['abos', 'abonnement|abos|streaming|netflix|tele|television|film|cinema|ordinateur'],
  ['eau', 'eau|eaux'],
  ['cafe', 'cafe|the|petit dejeuner'],
  ['resto', 'resto|restaurant|cantine|repas|dejeuner|diner'],
  ['courses', 'course|courses|marche|supermarche|nourriture|alimentation|fruit|legume|epicerie'],
  ['sante', 'sante|medecin|pharmacie|medicament|hopital|dentiste|mutuelle|soin'],
  ['beaute', 'beaute|coiffeur|coiffure|coiffeuse|maquillage|parfum|cosmetique|barbier|ongle'],
  ['vetements', 'vetement|habit|chaussure|tenue|couture|pagne'],
  ['shopping', 'shopping|achat|boutique'],
  ['sport', 'sport|foot|football|gym|fitness|salle|basket|piscine'],
  ['musique', 'musique|concert|instrument|guitare|piano|spotify'],
  ['voyage', 'voyage|vacances|avion|hotel|billet|plage'],
  ['cadeau', 'cadeau|anniversaire|noel'],
  ['loisirs', 'loisir|sortie|fete|soiree|jeux|jeu'],
  ['travaux', 'travaux|bricolage|reparation|outil|jardin|entretien'],
  ['maison', 'maison|loyer|logement|appartement|meuble|canape'],
  ['salaire', 'salaire|paie|revenu'],
] as [Scene, string][]).map(([s, words]) => [s, new RegExp(`(?:^|[^a-z0-9])(?:${words})(?:s|x)?(?![a-z0-9])`)])

/** L'image qui va avec un nom de budget, ou rien si aucun mot n'est reconnu. */
export const sceneFor = (name: string) => HINTS.find(([, r]) => r.test(fold(name)))?.[0]
