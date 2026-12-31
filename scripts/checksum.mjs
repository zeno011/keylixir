// Writes the SHA-256 of the installer next to it, to be published with it: the installer is not signed.
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'

const { version } = JSON.parse(await readFile('package.json', 'utf8'))
const name = `Keylixir-Setup-${version}.exe`
const sum = createHash('sha256').update(await readFile(`release/${name}`)).digest('hex')
await writeFile('release/SHA256SUMS.txt', `${sum}  ${name}\n`)
console.log(`${sum}  ${name}`)
