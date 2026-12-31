import { beforeAll, describe, expect, it } from 'vitest'
import { NO_AUTOMATION, type Game } from './automation'
import { newGames, parseCollection, withGames, writeCollection } from './collection'
import { serialize } from './files'
import { createBackup, parseBackup, type Backup } from '../protocol/backup'
import { Keyboard } from '../protocol/keyboard'
import { MockKeyboard } from '../protocol/mock'
import { Transport } from '../protocol/transport'

let backup: Backup
let board = ''
beforeAll(async () => {
  const transport = new Transport(new MockKeyboard(), 50)
  await transport.open()
  backup = await createBackup(new Keyboard(transport), 'Mine')
  board = backup.board
})
const entry = (id: string, name = id) => ({ id, name, board, savedAt: '2026-12-25T00:00:00.000Z', data: serialize(backup) })
const game = (exe: string, target: Game['target']): Game => ({ exe, name: exe, target })
/** The file, with a part changed by hand. */
const altered = (change: (file: { version: number; profiles: Record<string, unknown>[]; games: unknown[] }) => void) => {
  const file = JSON.parse(writeCollection([entry('a'), entry('b')], []))
  change(file)
  return JSON.stringify(file)
}

describe('a file with every saved profile', () => {
  it('gives back the same profiles and games', () => {
    const games = [game('one.exe', { saved: 'b' }), game('two.exe', { slot: 2 }), game('three.exe', null)]
    const read = parseCollection(writeCollection([entry('a', 'Shooter'), entry('b', 'Racing')], games), board)!
    expect(read.profiles.map(({ id, name }) => [id, name])).toEqual([['a', 'Shooter'], ['b', 'Racing']])
    expect(read.profiles[0].backup).toEqual(parseBackup(serialize(backup), board))
    expect(read.games).toEqual(games)
  })
  it('is told from the other files', () => {
    expect(parseCollection(serialize(backup), board)).toBeNull()
    expect(parseCollection('{ half', board)).toBeNull()
    expect(parseCollection('null', board)).toBeNull()
    expect(() => parseBackup(writeCollection([], []), board)).toThrow('several profiles')
  })
  it('is refused as a whole for one bad profile, which is named', () => {
    expect(() => parseCollection(altered((f) => { f.profiles[1].data = '{ half' }), board)).toThrow('Nothing was added because of “b”')
    expect(() => parseCollection(altered(() => {}), '00000000')).toThrow('another keyboard model')
    for (const change of [
      (f) => { f.profiles[1].id = 'a' }, (f) => { f.profiles[1].name = ' ' }, (f) => { f.profiles[1] = null as never }, (f) => { f.profiles = {} as never },
    ] as Parameters<typeof altered>[0][]) expect(() => parseCollection(altered(change), board)).toThrow('incomplete or damaged')
    expect(() => parseCollection(altered((f) => { f.version = 2 }), board)).toThrow('newer version')
  })
  it('leaves a game without a profile when the file does not hold it', () => {
    expect(parseCollection(writeCollection([entry('a')], [game('one.exe', { saved: 'gone' })]), board)!.games).toEqual([game('one.exe', null)])
  })
})

describe('the games of the file', () => {
  const own = [game('one.exe', { slot: 1 })]
  it('are only those that are not in the list, once each', () => {
    const games = [game('one.exe', { saved: 'a' }), game('two.exe', { saved: 'a' }), game('two.exe', { slot: 0 })]
    expect(newGames({ profiles: [], games }, own)).toEqual([games[1]])
  })
  it('follow the new identifiers, and leave the rest of the settings alone', () => {
    const automation = { enabled: false, defaultSlot: 2, games: own }
    const added = withGames(automation, [game('two.exe', { saved: 'a' }), game('three.exe', { slot: 3 })], new Map([['a', 'new']]), 1)
    expect(added).toEqual({ enabled: false, defaultSlot: 2, games: [...own, game('two.exe', { saved: 'new' }), game('three.exe', { slot: 3 })] })
    // The first games of all: the profile in use becomes the default one, as when they are added by hand.
    expect(withGames(NO_AUTOMATION, [game('two.exe', null)], new Map(), 1).defaultSlot).toBe(1)
  })
})
