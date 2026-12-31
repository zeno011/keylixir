/**
 * What a release needs before it is built, and its text. Stops when the tag, the version and the changelog do not agree.
 *
 *   node scripts/release.mjs v1.2.3 notes.md    for this tag
 *   node scripts/release.mjs '' notes.md        dry run: for the version of package.json
 */
import { readFile, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

/** @param {{ tag: string, version: string, changelog: string }} release */
export function notesOf({ tag, version, changelog }) {
  if (tag && tag !== `v${version}`) throw new Error(`The tag is ${tag}, but package.json says ${version}`)
  const sections = changelog.replaceAll('\r\n', '\n').split(/^## /m).slice(1)
  const section = sections.find((s) => s.startsWith(`${version} (`))
  const text = section?.slice(section.indexOf('\n')).trim()
  if (!text) throw new Error(`CHANGELOG.md says nothing about ${version}`)
  return `${text}

## Install

Download \`Keylixir-Setup-${version}.exe\` and run it. It is not signed: Windows may show a warning. To check the file, compare its SHA-256 with \`SHA256SUMS.txt\`, see the README.
`
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [tag = '', out = 'notes.md'] = process.argv.slice(2)
  const { version } = JSON.parse(await readFile('package.json', 'utf8'))
  await writeFile(out, notesOf({ tag, version, changelog: await readFile('CHANGELOG.md', 'utf8') }))
  console.log(`Release ${version}`)
}
