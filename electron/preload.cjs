const { contextBridge, ipcRenderer } = require('electron')

/**
 * Everything the window may ask the computer. The matching types are in src/desktop.ts and the answers in main.cjs.
 * The keyboard itself goes through WebHID, not through here.
 */
contextBridge.exposeInMainWorld('desktop', {
  library: {
    list: () => ipcRenderer.invoke('library:list'),
    damaged: () => ipcRenderer.invoke('library:damaged'),
    /** @param {string} id */
    read: (id) => ipcRenderer.invoke('library:read', id),
    /** @param {object} profile */
    save: (profile) => ipcRenderer.invoke('library:save', profile),
    /** @param {string} id @param {string} name */
    rename: (id, name) => ipcRenderer.invoke('library:rename', id, name),
    /** @param {string} id */
    remove: (id) => ipcRenderer.invoke('library:remove', id),
  },
  loans: {
    /** @param {string} board */
    list: (board) => ipcRenderer.invoke('loans:list', board),
    /** @param {object} loan */
    open: (loan) => ipcRenderer.invoke('loans:open', loan),
    /** @param {object} loan */
    setState: (loan) => ipcRenderer.invoke('loans:set-state', loan),
    /** @param {string} board @param {number} slot */
    close: (board, slot) => ipcRenderer.invoke('loans:close', board, slot),
  },
  calibration: {
    /** @param {string} board */
    open: (board) => ipcRenderer.invoke('calibration:open', board),
    /** @param {string} board */
    close: (board) => ipcRenderer.invoke('calibration:close', board),
    /** @param {string} board */
    isOpen: (board) => ipcRenderer.invoke('calibration:is-open', board),
  },
  trouble: {
    interrupted: () => ipcRenderer.invoke('trouble:interrupted'),
    told: () => ipcRenderer.invoke('trouble:told'),
  },
  updates: {
    latest: () => ipcRenderer.invoke('updates:latest'),
  },
  games: {
    /** @param {string[]} programs */
    watch: (programs) => ipcRenderer.invoke('games:watch', programs),
    programs: () => ipcRenderer.invoke('games:programs'),
    browse: () => ipcRenderer.invoke('games:browse'),
    /** @param {(seen: object) => void} listener */
    onSeen: (listener) => {
      /** @param {unknown} _ @param {object} seen */
      const on = (_, seen) => listener(seen)
      ipcRenderer.on('games:seen', on)
      return () => { ipcRenderer.removeListener('games:seen', on) }
    },
  },
  background: {
    /** @param {object} options */
    set: (options) => ipcRenderer.invoke('background:set', options),
    /** @param {object} profiles */
    setProfiles: (profiles) => ipcRenderer.invoke('background:set-profiles', profiles),
    /** @param {(slot: number) => void} listener */
    onProfile: (listener) => {
      /** @param {unknown} _ @param {number} slot */
      const on = (_, slot) => listener(slot)
      ipcRenderer.on('background:profile', on)
      return () => { ipcRenderer.removeListener('background:profile', on) }
    },
    /** @param {object} text */
    tell: (text) => ipcRenderer.invoke('background:tell', text),
    /** @param {object} card */
    showCard: (card) => ipcRenderer.invoke('background:show-card', card),
    hideCard: () => ipcRenderer.invoke('background:hide-card'),
    /** @param {object | null} question */
    setUnsaved: (question) => ipcRenderer.invoke('background:set-unsaved', question),
    /** @param {() => void} listener */
    onQuitting: (listener) => {
      const on = () => listener()
      ipcRenderer.on('background:quitting', on)
      return () => { ipcRenderer.removeListener('background:quitting', on) }
    },
    /** @param {boolean} on */
    setBorrowed: (on) => ipcRenderer.invoke('background:set-borrowed', on),
    /** @param {() => void} listener */
    onReturning: (listener) => {
      const on = () => listener()
      ipcRenderer.on('background:returning', on)
      return () => { ipcRenderer.removeListener('background:returning', on) }
    },
    /** @param {() => void} listener */
    onHidden: (listener) => {
      const on = () => listener()
      ipcRenderer.on('background:hidden', on)
      return () => { ipcRenderer.removeListener('background:hidden', on) }
    },
    returned: () => ipcRenderer.invoke('background:returned'),
    asked: () => ipcRenderer.invoke('background:asked'),
    quit: () => ipcRenderer.invoke('background:quit'),
    autostart: () => ipcRenderer.invoke('background:autostart'),
    /** @param {boolean} on */
    setAutostart: (on) => ipcRenderer.invoke('background:set-autostart', on),
  },
})
