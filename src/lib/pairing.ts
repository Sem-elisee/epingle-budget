import { deriveBox, openSecret, sealSecret, SyncError, type Remote } from './vault'

/** Sans 0 O 1 I L, faciles à confondre. */
const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
export const CODE_LENGTH = 6

/** 31 caractères : les octets 248 à 255 sont retirés, sinon les premiers sortiraient plus souvent. */
export function drawCode(): string {
  let code = ''
  while (code.length < CODE_LENGTH) for (const n of crypto.getRandomValues(new Uint8Array(16))) {
    if (n < 248 && code.length < CODE_LENGTH) code += LETTERS[n % 31]
  }
  return code
}

/** Accepte minuscules, espaces et tirets. `code` : caractères valables, collés. `invalid` : caractères qu'un code ne contient jamais. */
export function checkCode(text: string): { code: string; complete: boolean; invalid: string[] } {
  const all = [...text.toUpperCase().replace(/[\s\p{Pd}\p{Cf}]/gu, '')]
  const code = all.filter((c) => LETTERS.includes(c)).join('')
  const invalid = [...new Set(all.filter((c) => !LETTERS.includes(c)))]
  return { code, complete: code.length === CODE_LENGTH && !invalid.length, invalid }
}

/** Dépôt en cours de cet appareil. Retenu avant l'envoi : une réponse perdue ne laisse pas traîner un code inconnu. */
export interface Slot { get: () => Promise<string | undefined>; set: (id: string | undefined) => Promise<void> }

export async function cancelBox(remote: Pick<Remote, 'withdraw'>, slot: Slot) {
  const id = await slot.get()
  if (!id) return
  await remote.withdraw(id)
  await slot.set(undefined)
}

/** Dépose le secret, chiffré par un code neuf. Le code précédent de cet appareil est d'abord annulé. */
export async function giveCode(remote: Pick<Remote, 'withdraw' | 'deposit'>, slot: Slot, secret: Uint8Array): Promise<{ code: string; expires: number }> {
  await cancelBox(remote, slot)
  const code = drawCode()
  const box = await deriveBox(code)
  const data = await sealSecret(box, secret)
  await slot.set(box.id)
  // Compté depuis l'envoi : l'appareil n'annonce jamais plus de temps qu'il n'en reste.
  const start = Date.now()
  const answer = await remote.deposit(box.id, data)
  if (answer.etat === 'ok') return { code, expires: start + answer.duree * 1000 }
  await slot.set(undefined)
  throw new SyncError(answer.etat === 'bloque' ? 'locked' : answer.etat === 'plein' ? 'full' : 'server')
}

/** Échange le code contre le secret. Le dépôt disparaît du service : le même code ne marche pas deux fois. */
export async function takeCode(remote: Pick<Remote, 'take'>, text: string): Promise<Uint8Array<ArrayBuffer>> {
  const { code, complete } = checkCode(text)
  // Un code mal recopié ne coûte pas un essai.
  if (!complete) throw new SyncError('badcode')
  const box = await deriveBox(code)
  const answer = await remote.take(box.id)
  if (answer.etat === 'bloque') throw new SyncError('locked')
  if (answer.etat !== 'ok') throw new SyncError('badcode')
  return openSecret(box, answer.data)
}
