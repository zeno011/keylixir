const { BrowserWindow, screen, session } = require('electron')

/** How long each card stays, in ms. The one that waits for the user stays until `hide`. */
const TIMES = { profile: 2000, failed: 5000, held: null }
/** The page fades out before its window goes: otherwise the next card would first show the last image of this one. */
const FADE = 250
const SIZE = { width: 360, height: 92 }
const COLOUR = /^#[0-9a-f]{6}$/i

/**
 * A small window in the corner of the main screen, over the other ones, for what the user would miss while the app is out of sight.
 * It takes neither the focus nor the clicks. Made at the first need.
 * @param {{ url: string, serve: (session: Electron.Session) => void, away: () => boolean, display?: () => Electron.Display }} options
 * `away`: the main window is out of sight
 */
function createCard({ url, serve, away, display = () => screen.getPrimaryDisplay() }) {
  /** @type {BrowserWindow | null} */
  let win = null
  /** Goes up at each call: what was still loading is then too old. */
  let turn = 0
  /** @type {NodeJS.Timeout | undefined} */
  let timer

  function make() {
    // Its own session, in memory: the one of the app may reach the keyboard.
    const own = session.fromPartition('card')
    if (!own.protocol.isProtocolHandled('app')) serve(own)
    own.setPermissionCheckHandler(() => false)
    own.setPermissionRequestHandler((_wc, _permission, callback) => callback(false))
    own.setDevicePermissionHandler(() => false)
    const made = new BrowserWindow({
      ...SIZE, show: false, frame: false, transparent: true, hasShadow: false, resizable: false, minimizable: false, maximizable: false,
      focusable: false, skipTaskbar: true, title: 'Keylixir',
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, devTools: false, session: own },
    })
    made.setIgnoreMouseEvents(true)
    // Above the taskbar and the games in a borderless window.
    made.setAlwaysOnTop(true, 'screen-saver')
    made.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    made.on('closed', () => { if (win === made) win = null })
    return made
  }
  /** The page has no other link with the app than its address. The turn makes each address a new one. @param {object | null} card */
  const load = (card) => win?.loadURL(`${url}#${encodeURIComponent(JSON.stringify({ ...card, turn }))}`)

  function hide() {
    turn++
    clearTimeout(timer)
    if (!win?.isVisible()) return
    void load(null)?.catch(() => {})
    timer = setTimeout(() => win?.hide(), FADE)
  }

  return {
    hide,
    /** @param {{ kind: keyof typeof TIMES, title: string, detail: string, calm: boolean, colours: Record<string, string> }} card */
    async show(card) {
      if (!away()) return
      const mine = ++turn
      clearTimeout(timer)
      win ??= make()
      try {
        await load(card)
      } catch {
        // Replaced by the next one, or the app is quitting. Nothing else depends on the card.
        return
      }
      if (mine !== turn || !win || !away()) return
      const { workArea } = display()
      win.setBounds({ x: workArea.x + workArea.width - SIZE.width, y: workArea.y + workArea.height - SIZE.height, ...SIZE })
      win.showInactive()
      const time = TIMES[card.kind]
      if (time !== null) timer = setTimeout(hide, time)
    },
    /** With the main window: the app only quits once no window is left. */
    destroy() {
      turn++
      clearTimeout(timer)
      win?.destroy()
      win = null
    },
  }
}

/** What the page asked to show, or null when it is not a card. @param {any} card */
function parseCard(card) {
  if (!card || !Object.hasOwn(TIMES, card.kind)) return null
  const colours = Object.entries(card.colours ?? {}).filter(([, c]) => typeof c === 'string' && COLOUR.test(c))
  return {
    kind: /** @type {keyof typeof TIMES} */ (card.kind), title: String(card.title).slice(0, 200), detail: String(card.detail).slice(0, 200),
    calm: card.calm === true, colours: /** @type {Record<string, string>} */ (Object.fromEntries(colours)),
  }
}

module.exports = { createCard, parseCard }
