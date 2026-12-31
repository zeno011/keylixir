const { app, BrowserWindow, dialog, ipcMain, Menu, net, protocol, screen, shell } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { HIDDEN, createBackground } = require('./background.cjs')
const { createCard, parseCard } = require('./card.cjs')
const { createCalibrations } = require('./calibration.cjs')
const { createWatcher, openPrograms, programFrom, runningPrograms } = require('./games.cjs')
const { createLibrary } = require('./library.cjs')
const { createLoans } = require('./loans.cjs')
const { contentPolicy, pageFile } = require('./page.cjs')
const { createFailure } = require('./startup.cjs')
const { createTrouble } = require('./trouble.cjs')
const { latestVersion, parseVersion } = require('./updates.cjs')

/** The only keyboard the app may access, gamepad mode included. Shared with src/protocol/transport.ts. */
const IDENTITIES = /** @type {string[][]} */ (require('./identities.json')).map((pair) => pair.map((hex) => parseInt(hex, 16)))
const ORIGIN = 'app://keyz'
/** Another folder can be given in the end-to-end tests only, like the programs below. */
const DIST = (!app.isPackaged && process.env.KEYLIXIR_TEST_DIST) || path.join(__dirname, '..', 'dist')
/** Replaces the list of running programs in the end-to-end tests; ignored in the installed app. */
const TEST_PROGRAMS = app.isPackaged ? undefined : process.env.KEYLIXIR_TEST_PROGRAMS
/** Asked instead of GitHub in the end-to-end tests; ignored in the installed app. */
const TEST_UPDATES = app.isPackaged ? undefined : process.env.KEYLIXIR_TEST_UPDATES
/** The windows of the end-to-end tests stay out of the way of the developer: never the focus, and the second screen if there is one. */
const QUIET = !app.isPackaged && !!process.env.KEYLIXIR_TEST_QUIET

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }])

/** @param {{ vendorId?: number, productId?: number }} d */
const isKeyboard = (d) => IDENTITIES.some(([v, p]) => d.vendorId === v && d.productId === p)
/** @param {unknown} url */
const sameOrigin = (url) => typeof url === 'string' && (url === ORIGIN || url.startsWith(`${ORIGIN}/`))

const fail = createFailure({ folder: () => app.getPath('userData'), language: () => app.getLocale(), show: (title, body) => dialog.showErrorBox(title, body), quit: () => app.exit(1) })
// Not `showErrorBox`: it would stop the whole process until the answer, with the exchanges with the keyboard.
const trouble = createTrouble({ folder: () => app.getPath('userData'), language: () => app.getLocale(), show: (options) => dialog.showMessageBox(options) })
/**
 * Our page has run: its first call says so, since `did-finish-load` also comes for the error page of Chromium.
 * From then on, quitting would lose what is not saved, or cut a write to the keyboard.
 */
let started = false
process.on('uncaughtException', (e) => { if (started) trouble.unexpected(e); else fail(e) })
process.on('unhandledRejection', (e) => { trouble.record(e) })
app.on('quit', () => trouble.quit())

/** The window of the app. The card of card.cjs is another one. @type {BrowserWindow | undefined} */
let main
const getWindow = () => main
/** Out of sight: minimised, or hidden next to the clock. */
const away = () => !!main && (main.isMinimized() || !main.isVisible())
/** Another screen than the main one, if there is one. */
const otherDisplay = () => screen.getAllDisplays().find((d) => d.id !== screen.getPrimaryDisplay().id)
const card = createCard({ url: `${ORIGIN}/card.html`, serve: (session) => serve(session.protocol), away, display: () => (QUIET && otherDisplay()) || screen.getPrimaryDisplay() })
function showWindow() {
  const win = getWindow()
  if (QUIET) return win?.showInactive()
  if (win?.isMinimized()) win.restore()
  win?.show()
  win?.focus()
}
const background = createBackground(getWindow, showWindow, away)

function createWindow() {
  const win = new BrowserWindow({
    width: 1280, height: 860, minWidth: 1040, minHeight: 700, backgroundColor: '#15171b', title: 'Keylixir',
    show: !QUIET && !process.argv.includes(HIDDEN),
    // Windows then never activates it, whatever a test does with it.
    focusable: !QUIET,
    // Otherwise a window that starts hidden believes it is visible, and the live preview would run for nothing.
    paintWhenInitiallyHidden: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, devTools: !app.isPackaged, preload: path.join(__dirname, 'preload.cjs') },
  })
  main = win
  win.on('closed', () => {
    main = undefined
    card.destroy()
  })
  win.on('show', card.hide)
  win.on('restore', card.hide)
  // The page that would have taken it away is gone.
  win.webContents.on('did-navigate', card.hide)
  win.webContents.on('render-process-gone', card.hide)
  if (QUIET && !process.argv.includes(HIDDEN)) {
    const other = otherDisplay()?.workArea
    if (other) win.setBounds({ x: other.x, y: other.y, width: 1280, height: 860 })
    win.showInactive()
  }
  background.attach(win)
  const { session } = win.webContents
  session.setPermissionCheckHandler((_wc, permission, origin) => permission === 'hid' && sameOrigin(origin))
  session.setPermissionRequestHandler((_wc, _permission, callback) => callback(false))
  session.setDevicePermissionHandler((d) => d.deviceType === 'hid' && sameOrigin(d.origin) && isKeyboard(/** @type {Electron.HIDDevice} */ (d.device)))
  session.on('select-hid-device', (event, details, callback) => {
    event.preventDefault()
    callback(details.deviceList.find(isKeyboard)?.deviceId)
  })
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, url) => {
    if (!sameOrigin(url)) event.preventDefault()
  })
  /** @param {string} why */
  const pageGone = async (why) => {
    if (background.quitting) return
    // Also when it is hidden next to the clock: the profiles no longer follow the games.
    showWindow()
    const answer = await trouble.pageGone(new Error(why))
    if (!answer || win.isDestroyed()) return
    if (answer === 'quit') background.quit()
    // A failure comes back here through `did-fail-load`.
    else win.loadURL(`${ORIGIN}/index.html`).catch(() => {})
  }
  win.webContents.on('render-process-gone', (_event, { reason, exitCode }) => { if (reason !== 'clean-exit') void pageGone(`render-process-gone: ${reason} (${exitCode})`) })
  // The first load has its own message, below. ERR_ABORTED: replaced by another load.
  win.webContents.on('did-fail-load', (_event, code, description, url, isMainFrame) => { if (started && isMainFrame && code !== -3) void pageGone(`${description} (${code}) ${url}`) })
  win.loadURL(`${ORIGIN}/index.html`).catch((e) => {
    // Reloaded or closed while it was loading: not a failure.
    if (e?.code !== 'ERR_ABORTED' && !started) fail(e)
  })
}

/** Answers the calls of preload.cjs, from our own page only. */
function handleCalls() {
  /** @param {string} channel @param {(...args: any[]) => unknown} action */
  const answer = (channel, action) => ipcMain.handle(channel, (event, ...args) => {
    if (!sameOrigin(event.senderFrame?.url)) throw new Error('Refused')
    started = true
    return action(...args)
  })
  const library = createLibrary(path.join(app.getPath('userData'), 'profiles'))
  answer('library:list', library.list)
  answer('library:damaged', library.damaged)
  answer('library:read', library.read)
  answer('library:save', library.save)
  answer('library:rename', library.rename)
  answer('library:remove', library.remove)
  const loans = createLoans(path.join(app.getPath('userData'), 'loans'))
  answer('loans:list', loans.list)
  answer('loans:open', loans.open)
  answer('loans:set-state', loans.setState)
  answer('loans:close', loans.close)
  const calibrations = createCalibrations(path.join(app.getPath('userData'), 'calibration'))
  answer('calibration:open', async (board) => {
    await calibrations.open(board)
    background.setCalibrating(true)
  })
  answer('calibration:close', async (board) => {
    background.setCalibrating(false)
    await calibrations.close(board)
  })
  answer('calibration:is-open', calibrations.isOpen)
  answer('trouble:interrupted', trouble.interrupted)
  answer('trouble:told', trouble.told)

  // Without an internet connection, there is nothing to say.
  answer('updates:latest', () => latestVersion(net.fetch, TEST_UPDATES).catch(() => null))

  const watcher = createWatcher(() => runningPrograms(TEST_PROGRAMS), (seen) => getWindow()?.webContents.send('games:seen', seen), { interval: TEST_PROGRAMS ? 200 : undefined, failed: (e) => { trouble.record(e) } })
  app.on('will-quit', watcher.stop)
  answer('games:watch', (programs) => watcher.watch(Array.isArray(programs) ? programs.filter((p) => typeof p === 'string').slice(0, 200) : []))
  answer('games:programs', () => openPrograms(TEST_PROGRAMS))
  answer('games:browse', async () => {
    const win = getWindow()
    if (!win) return null
    const { filePaths } = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Windows (.exe)', extensions: ['exe'] }] })
    return filePaths[0] ? programFrom(filePaths[0]) : null
  })

  answer('background:set', (options) => background.set({ on: options?.on === true, open: String(options?.open), quit: String(options?.quit) }))
  answer('background:set-profiles', (p) => background.setProfiles({ names: Array.isArray(p?.names) ? p.names.map(String) : [], current: Number(p?.current), free: p?.free === true }))
  answer('background:tell', (t) => background.tell({ title: String(t?.title), body: String(t?.body), version: parseVersion(t?.version) }))
  answer('background:show-card', (c) => {
    const parsed = parseCard(c)
    if (parsed) return card.show(parsed)
  })
  answer('background:hide-card', card.hide)
  answer('background:set-unsaved', (q) => background.setUnsaved(q ? { title: String(q.title), body: String(q.body), stay: String(q.stay), leave: String(q.leave) } : null))
  answer('background:asked', background.asked)
  answer('background:set-borrowed', (on) => background.setBorrowed(on === true))
  answer('background:returned', background.returned)
  answer('background:quit', background.quit)
  answer('background:autostart', background.autostart)
  answer('background:set-autostart', (on) => background.setAutostart(on === true))
}

/** Gives the files of the page to a session. @param {Electron.Protocol} to */
function serve(to) {
  let html = ''
  // Said by the page itself, which cannot load either.
  try { html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8') } catch {}
  const policy = contentPolicy(html)
  to.handle('app', async (request) => {
    const file = pageFile(DIST, request.url)
    if (typeof file === 'number') return new Response(null, { status: file })
    // No `try` here, on purpose: a missing file must stay a failed request. Any answer instead, even a 404, counts as a page for
    // `loadURL`, and the window would be empty without a word.
    const res = await net.fetch(pathToFileURL(file).toString())
    const headers = new Headers(res.headers)
    headers.set('Content-Security-Policy', policy)
    return new Response(res.body, { status: res.status, headers })
  })
}

// The one that the installer gives to the shortcut: Windows shows no notification of an app that it cannot recognise.
if (app.isPackaged) app.setAppUserModelId('app.keylixir')

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', showWindow)
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null)
    serve(protocol)
    handleCalls()
    createWindow()
  }).catch(fail)
  app.on('window-all-closed', () => app.quit())
}
