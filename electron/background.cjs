const { app, dialog, Menu, Notification, shell, Tray } = require('electron')
const path = require('node:path')
const { releasePage } = require('./updates.cjs')

/** Argument Windows passes when it starts the app by itself: the window then stays hidden. */
const HIDDEN = '--hidden'
/** Longest wait for the page to give back what the games borrowed, in ms. */
const RETURN_LIMIT = 10_000
/** The same when the page only has to close the calibration, which takes one command. */
const CALIBRATION_LIMIT = 1000

/**
 * Keeps the app running next to the clock once its window is closed, so that it can still follow the games.
 * @param {() => Electron.BrowserWindow | undefined} getWindow
 * @param {() => void} show
 * @param {() => boolean} away the window is out of sight
 */
function createBackground(getWindow, show, away) {
  /** @type {Tray | null} */
  let tray = null
  /** What the menu of the icon shows. `free`: the page can change profile now. */
  let texts = { open: '', quit: '' }
  /** @type {{ names: string[], current: number, free: boolean }} */
  let profiles = { names: [], current: 0, free: false }
  /** Kept until it is closed: its click would be lost with it. @type {Electron.Notification | null} */
  let notice = null
  let quitting = false
  app.on('before-quit', () => { quitting = true })
  /** What to ask before quitting, while the page holds changes that are not saved. @type {{ title: string, body: string, stay: string, leave: string } | null} */
  let unsaved = null
  /** Places of the keyboard are borrowed for a game: the page gives them back before the app quits. */
  let borrowed = false
  /** The calibration is open: the keyboard would type nothing after the app has quit. The page closes it before. */
  let calibrating = false
  /** Runs while the page does so. @type {NodeJS.Timeout | undefined} */
  let returning
  /** The Windows dialog is on screen. */
  let asking = false
  /** Runs until the page says that it shows the question. @type {NodeJS.Timeout | undefined} */
  let silence

  /** For a page that no longer answers: the user must always be able to quit. */
  /** @param {Electron.BrowserWindow} win @param {NonNullable<typeof unsaved>} question */
  async function ask(win, { title, body, stay, leave }) {
    if (asking) return
    asking = true
    try {
      const { response } = await dialog.showMessageBox(win, { type: 'warning', title: app.getName(), message: title, detail: body, buttons: [leave, stay], defaultId: 1, cancelId: 1, noLink: true })
      if (response !== 0) return
      unsaved = null
      // The page may only be slow: it still gets the time to give back what the games borrowed. Otherwise the app quits at once.
      if (borrowed || calibrating) giveBack(win)
      else win.destroy()
    } finally {
      asking = false
    }
  }

  /** The page is done, or takes too long: what is left is done at the next connection. */
  const leave = () => {
    clearTimeout(returning)
    returning = undefined
    borrowed = calibrating = false
    // Does not close again: the app quits, as its last window is gone.
    getWindow()?.destroy()
  }

  /** The page gives back what was borrowed and closes the calibration, then the app quits. @param {Electron.BrowserWindow} win */
  const giveBack = (win) => {
    if (returning) return
    returning = setTimeout(leave, borrowed ? RETURN_LIMIT : CALIBRATION_LIMIT)
    win.webContents.send('background:returning')
  }

  /** The page checks again on its side: the keyboard may have changed since this menu was drawn. @param {number} slot */
  const choose = (slot) => {
    if (profiles.free && !calibrating && slot !== profiles.current) getWindow()?.webContents.send('background:profile', slot)
    // Windows has already moved the mark, and the change may fail.
    draw()
  }
  const draw = () => {
    if (!tray || tray.isDestroyed()) return
    const { names, current, free } = profiles
    tray.setContextMenu(Menu.buildFromTemplate([
      ...names.map((name, slot) => /** @type {Electron.MenuItemConstructorOptions} */ ({
        // A single & would underline the next letter.
        label: name.replaceAll('&', '&&'), type: 'radio', checked: slot === current, enabled: free && !calibrating, click: () => choose(slot),
      })),
      ...(names.length ? [/** @type {Electron.MenuItemConstructorOptions} */ ({ type: 'separator' })] : []),
      { label: texts.open, click: show }, { type: 'separator' }, { label: texts.quit, click: () => app.quit() },
    ]))
  }

  return {
    get active() { return tray !== null },
    get quitting() { return quitting },
    /** Closing the window hides it while the tray icon is there. Otherwise it quits, and asks first if changes would be lost. @param {Electron.BrowserWindow} win */
    attach(win) {
      win.on('close', (event) => {
        if (tray && !quitting) {
          event.preventDefault()
          win.webContents.send('background:hidden')
          return win.hide()
        }
        if (!unsaved) {
          if (!borrowed && !calibrating) return
          event.preventDefault()
          return giveBack(win)
        }
        event.preventDefault()
        // The user may stay: the next close is then an ordinary one again.
        quitting = false
        show()
        const question = unsaved
        clearTimeout(silence)
        silence = setTimeout(() => { if (!win.isDestroyed()) void ask(win, question) }, 2000)
        win.webContents.send('background:quitting')
      })
      // The changes went away with the page: nothing is left to ask about.
      const forget = () => {
        unsaved = null
        borrowed = calibrating = false
        clearTimeout(silence)
        clearTimeout(returning)
        // And so did the keyboard, until the page connects again.
        profiles = { names: [], current: 0, free: false }
        draw()
      }
      win.webContents.on('did-navigate', forget)
      win.webContents.on('render-process-gone', forget)
      win.on('closed', forget)
    },
    /** @param {{ on: boolean, open: string, quit: string }} options menu texts, already translated */
    set({ on, open, quit }) {
      if (!on) {
        tray?.destroy()
        tray = null
        // Without the icon, a hidden window could not be reached any more.
        if (getWindow()?.isVisible() === false) show()
        return
      }
      if (!tray) {
        tray = new Tray(path.join(__dirname, 'tray.png'))
        tray.setToolTip(app.getName())
        tray.on('click', show)
      }
      texts = { open, quit }
      draw()
    },
    /** The profiles of the keyboard, without any while there is none. @param {typeof profiles} now */
    setProfiles(now) {
      profiles = now
      draw()
    },
    /** For what went wrong while the window was out of sight: nobody sees its messages. A click opens it, or the page of `version`. @param {{ title: string, body: string, version: string | null }} text */
    tell({ title, body, version }) {
      if (!away() || !Notification.isSupported()) return
      notice = new Notification({ title, body })
      notice.on('click', () => { if (version) void shell.openExternal(releasePage(version)); else show() })
      notice.on('close', () => { notice = null })
      notice.show()
    },
    /** @param {typeof unsaved} question */
    setUnsaved(question) { unsaved = question },
    /** The page shows the question: the Windows one is not needed. */
    asked() { clearTimeout(silence) },
    /** @param {boolean} on */
    setBorrowed(on) { borrowed = on },
    /** @param {boolean} on */
    setCalibrating(on) {
      calibrating = on
      draw()
    },
    returned() { if (returning) leave() },
    /** The user accepts to lose the changes. */
    quit() {
      unsaved = null
      app.quit()
    },
    /** null when it cannot be set: only the installed Windows app can start by itself. */
    autostart: () => (app.isPackaged && process.platform === 'win32' ? app.getLoginItemSettings({ args: [HIDDEN] }).openAtLogin : null),
    /** @param {boolean} on */
    setAutostart(on) {
      if (app.isPackaged && process.platform === 'win32') app.setLoginItemSettings({ openAtLogin: on, args: [HIDDEN] })
    },
  }
}

module.exports = { HIDDEN, createBackground }
