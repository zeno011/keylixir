import { readFile } from 'node:fs/promises'
import { describe, expect, it } from 'vitest'
import { version } from '../package.json'
import { notesOf } from '../scripts/release.mjs'

describe('text of a release', () => {
  const changelog = '# Changelog\r\n\r\n## 1.2.3 (1 January 2027)\r\n\r\n- New\r\n\r\n## 1.2.30 (2 January 2027)\r\n\r\n- Other\r\n\r\n## 1.0.0 (3 January 2026)\r\n'
  it('takes the section of the version', () => {
    const notes = notesOf({ tag: 'v1.2.3', version: '1.2.3', changelog })
    expect(notes).toMatch(/^- New\n\n## Install\n/)
    expect(notes).not.toContain('Other')
    expect(notesOf({ tag: '', version: '1.2.30', changelog })).toMatch(/^- Other\n/)
  })
  it('stops when the tag, the version and the changelog do not agree', () => {
    expect(() => notesOf({ tag: 'v1.2.4', version: '1.2.3', changelog })).toThrow('The tag is v1.2.4')
    for (const version of ['1.2.4', '1.2', '1.0.0']) expect(() => notesOf({ tag: '', version, changelog })).toThrow('says nothing')
  })
  it('is ready for this version', async () => {
    expect(notesOf({ tag: `v${version}`, version, changelog: await readFile('CHANGELOG.md', 'utf8') })).toContain(`Keylixir-Setup-${version}.exe`)
  })
})
