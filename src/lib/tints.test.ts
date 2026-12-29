import { expect, it } from 'vitest'
import { STARTERS } from './store'
import { SCENES, sceneFor } from './tints'

it('propose l’image qui va avec le nom', () => {
  const cases = {
    'Épargne': 'epargne', 'Mes économies': 'epargne', 'Église': 'eglise', 'Dîme et offrandes': 'eglise', 'Zakat': 'mosquee', 'Dons': 'don',
    'Voiture': 'voiture', 'Essence voiture': 'carburant', 'Eau et électricité': 'energie', 'Facture d’eau': 'eau', 'Café': 'cafe', 'Coiffeur': 'beaute',
    'Chats': 'animaux', 'École des enfants': 'enfants', 'Jeux vidéo': 'loisirs', 'Crédit': 'banque', 'Loyer': 'maison', 'Assurance': 'urgence',
  }
  expect(Object.fromEntries(Object.keys(cases).map((n) => [n, sceneFor(n)]))).toEqual(cases)
})
it('ne devine pas au milieu d’un mot', () => {
  for (const n of ['', 'Divers', 'Bateau', 'Achats', 'Château', 'Théâtre']) expect(sceneFor(n) ?? null).toBe(n === 'Achats' ? 'shopping' : null)
})
it('chaque budget de départ a une image nommée', () => {
  for (const s of STARTERS) expect(SCENES[s.scene]).toBeTruthy()
})
