import type { TestApp } from './app'

/** By how many pixels the page is wider than the window. */
export const overflow = (app: TestApp) => app.page.evaluate(() => {
  const shell = document.querySelector('.shell')!
  return shell.scrollWidth - shell.clientWidth
})
export const shrink = (app: TestApp, width = 1040) => app.electron.evaluate(({ BrowserWindow }, w) => BrowserWindow.getAllWindows()[0].setSize(w, 700), width)
