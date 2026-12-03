import { expect, test } from 'claude-code/testing'
import type { OfficeWalker } from '../../types'
import { characterFrame } from './characters'
import type { CharacterSheet } from './characters'

const walker: OfficeWalker = {
  id: 'main', kind: 'main', cast: 'plain', look: 0, title: 'Claude', appearance: 'custom',
  act: 'idle', from: [0, 0], route: [], departAt: 0, arriveAt: 0,
}

test('character poses can use available SVG space above the former 32 KiB ceiling', () => {
  const sheet: CharacterSheet = {
    keys: ['custom'], roster: ['custom'],
    columns: [{ status: 'custom', pose: quality => 'x'.repeat(quality === 0 ? 40_000 : 12_000) }],
  }
  const frame = characterFrame(sheet)
  frame.draw('<use href="#kF"/>', walker, true)
  const defs = frame.defs(45_000)
  expect(defs.includes('scale(0.25)')).toBe(true)
  expect(defs.length > 40_000 && defs.length <= 45_000).toBe(true)
})

test('seated poses get spare detail when the walking variants share the budget', () => {
  const sheet: CharacterSheet = {
    keys: ['custom'], roster: ['custom'],
    columns: [{ status: 'custom', pose: (quality, row) => String(row % 10).repeat(quality === 0 ? 4200 : 1800) }],
  }
  const frame = characterFrame(sheet)
  frame.draw('<use href="#fA"/><use href="#fB"/>', walker)
  frame.draw('<use href="#kF"/>', walker, true)
  const defs = frame.defs(8500)
  expect(defs.includes('id="cs0kF" transform="translate(-1 -2) scale(0.25)"')).toBe(true)
  expect(defs.includes('id="cs0fA" transform="translate(-1 -2) scale(0.25)"')).toBe(true)
  expect(defs.includes('shape-rendering="geometricPrecision"')).toBe(true)
  expect(defs.length <= 8500).toBe(true)
})
