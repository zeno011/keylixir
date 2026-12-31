import { mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { _electron, test as base, expect, type ElectronApplication, type Page } from '@playwright/test'

/** Closes the app without the question about changes that are not saved: it would wait on the screen for a click. */
async function close({ electron, page }: Pick<TestApp, 'electron' | 'page'>) {
  await page.evaluate(() => (window as unknown as { desktop: { background: { setUnsaved(q: null): Promise<void> } } }).desktop.background.setUnsaved(null)).catch(() => {})
  await electron.close()
}

export interface TestApp {
  electron: ElectronApplication
  page: Page
  /** Folder of its data. */
  data: string
  /** Replaces the list of running programs. The one in front begins with ">"; without any, it is the desktop. */
  programs(...names: string[]): Promise<void>
  /** Closes the app and opens it again with the same data. */
  restart(): Promise<void>
  connect(): Promise<void>
  open(name: string): Promise<void>
  activeProfile(): ReturnType<Page['getByLabel']>
}

export const test = base.extend<{ language: string; app: TestApp }>({
  language: ['en-US', { option: true }],
  app: async ({ language }, use, info) => {
    const data = await mkdtemp(path.join(tmpdir(), 'keylixir-e2e-'))
    const list = path.join(data, 'programs.txt')
    await writeFile(list, '')
    const errors: string[] = []
    const launch = async () => {
      const electron = await _electron.launch({
        args: [`--user-data-dir=${data}`, `--lang=${language}`, ...(process.env.CI ? ['--no-sandbox'] : []), path.join(import.meta.dirname, '..', '..')],
        env: { ...process.env as Record<string, string>, KEYLIXIR_TEST_PROGRAMS: list },
      })
      const page = await electron.firstWindow()
      page.on('pageerror', (e) => errors.push(e.message))
      page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
      return { electron, page }
    }
    const app: TestApp = {
      ...(await launch()),
      data,
      // Replaced in one go: read while it is being written, the list would be empty, as if every game had closed.
      async programs(...names) {
        await writeFile(`${list}.new`, names.join('\n'))
        // Windows may refuse while the app reads it.
        await expect(() => rename(`${list}.new`, list)).toPass({ intervals: [10], timeout: 5000 })
      },
      async restart() {
        await close(app)
        Object.assign(app, await launch())
      },
      async connect() {
        await app.page.getByRole('button', { name: /Try without a keyboard|Essayer sans clavier/ }).click()
        await expect(app.page.getByRole('navigation')).toBeVisible()
      },
      open: (name) => app.page.getByRole('navigation').getByRole('button', { name, exact: true }).click(),
      activeProfile: () => app.page.getByRole('combobox', { name: /Active profile|Profil actif/ }),
    }
    await use(app)
    if (info.status !== info.expectedStatus) await info.attach('window', { body: await app.page.screenshot(), contentType: 'image/png' }).catch(() => {})
    await close(app)
    await rm(data, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }).catch(() => {})
    expect(errors, 'errors in the console').toEqual([])
  },
})
export { expect }
