import { expect, it } from 'vitest'
import { settle } from './lock'

type Saved = NonNullable<Parameters<typeof settle>[0]>
const pin = (n: number, rev?: number, more = {}): Saved => ({ salt: new Uint8Array(16).fill(n), hash: new Uint8Array(32).fill(n), fails: 0, until: 0, rev, ...more })
const off = (rev: number): Saved => ({ off: true, rev })
const text = (s: Saved) => settle(s, undefined).share!
const code = (s: ReturnType<typeof settle>['keep']) => (s && 'hash' in s ? s.hash[0] : null)

it('un seul appareil a un code : l’autre le reçoit', () => {
  const { share } = settle(pin(1), undefined)
  const other = settle(undefined, share)
  expect(code(other.keep)).toBe(1)
  expect(other.keep).toMatchObject({ other: true, fails: 0 })
  expect(settle(other.keep, share)).toEqual({ keep: other.keep, share })
  expect(settle(undefined, undefined)).toEqual({ keep: undefined })
})
it('deux codes différents : le code partagé gagne', () => {
  const r = settle(pin(2), text(pin(1)))
  expect([code(r.keep), r.share]).toEqual([1, text(pin(1))])
})
it('changer ou retirer ici vaut partout', () => {
  expect(code(settle(pin(1, 1), text(pin(3, 2))).keep)).toBe(3)
  expect(settle(pin(3, 2), text(pin(1, 1))).share).toBe(text(pin(3, 2)))
  expect(settle(off(3), text(pin(3, 2))).share).toBe('3.off')
  expect(settle(pin(3, 2), '3.off').keep).toBeUndefined()
})
it('un retrait ailleurs n’enlève pas un code propre à cet appareil', () => {
  const r = settle(pin(5), '3.off')
  expect([code(r.keep), r.share]).toEqual([5, text(pin(5, 4))])
})
it('changés en même temps : les deux appareils gardent le même', () => {
  const [a, b] = [pin(1, 2), pin(2, 2)]
  expect(code(settle(a, text(b)).keep)).toBe(code(settle(b, text(a)).keep))
})
it('recevoir un code ne lève pas une attente', () => {
  expect(settle(pin(1, 1, { fails: 6, until: 99 }), text(pin(2, 2))).keep).toMatchObject({ fails: 6, until: 99 })
})
it('un texte abîmé est ignoré et remplacé', () => {
  for (const bad of ['', 'x', '0.off', '1.zz.zz', '-1.off', '1.off ', `1.${'a'.repeat(32)}`]) expect(settle(pin(1, 1), bad).share).toBe(text(pin(1, 1)))
})
