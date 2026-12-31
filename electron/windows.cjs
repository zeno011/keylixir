/**
 * The window in front, and the program it belongs to. Windows gives the identifier of any program, also one that runs as
 * administrator: nothing is opened, read or sent to it.
 */
const koffi = require('koffi')

const user32 = koffi.load('user32.dll')
koffi.proto('bool __stdcall EachWindow(intptr_t hwnd, intptr_t lParam)')
const EnumWindows = user32.func('bool __stdcall EnumWindows(EachWindow *each, intptr_t lParam)')
const EnumChildWindows = user32.func('bool __stdcall EnumChildWindows(intptr_t hwnd, EachWindow *each, intptr_t lParam)')
const GetForegroundWindow = user32.func('intptr_t __stdcall GetForegroundWindow()')
const GetWindowThreadProcessId = user32.func('uint32_t __stdcall GetWindowThreadProcessId(intptr_t hwnd, _Out_ uint32_t *pid)')
const GetClassNameW = user32.func('int __stdcall GetClassNameW(intptr_t hwnd, _Out_ uint16_t *text, int size)')
const GetWindowTextW = user32.func('int __stdcall GetWindowTextW(intptr_t hwnd, _Out_ uint16_t *text, int size)')
const IsWindowVisible = user32.func('bool __stdcall IsWindowVisible(intptr_t hwnd)')

/** Frame that Windows draws around an app of the Microsoft Store: it belongs to ApplicationFrameHost.exe, and the app is inside. */
const FRAME = 'ApplicationFrameWindow'
const INSIDE = 'Windows.UI.Core.CoreWindow'

/** @param {number} hwnd */
const owner = (hwnd) => {
  const pid = [0]
  GetWindowThreadProcessId(hwnd, pid)
  return pid[0]
}
/** @param {(hwnd: number, text: Uint16Array, size: number) => number} read @param {number} hwnd */
const text = (read, hwnd) => {
  const buffer = new Uint16Array(256)
  return String.fromCharCode(...buffer.subarray(0, read(hwnd, buffer, buffer.length)))
}
/** The program shown in this window. @param {number} hwnd */
function programOf(hwnd) {
  const pid = owner(hwnd)
  if (text(GetClassNameW, hwnd) !== FRAME) return pid
  let app = 0
  EnumChildWindows(hwnd, koffi.as((/** @type {number} */ child) => {
    if (text(GetClassNameW, child) === INSIDE) app = owner(child)
    return !app
  }, 'EachWindow *'), 0)
  return app || pid
}

/** Identifier of the program in front. 0 when there is none, during a change of window for example. */
function programInFront() {
  const hwnd = GetForegroundWindow()
  return hwnd ? programOf(hwnd) : 0
}

/** Apps of the Microsoft Store with a window: identifier, then title. @returns {Map<number, string>} */
function storeApps() {
  /** @type {number[]} */
  const frames = []
  EnumWindows(koffi.as((/** @type {number} */ hwnd) => {
    if (IsWindowVisible(hwnd) && text(GetClassNameW, hwnd) === FRAME) frames.push(hwnd)
    return true
  }, 'EachWindow *'), 0)
  // One that Windows has put to sleep has an empty frame: it is not open for the user.
  return new Map(frames.flatMap((hwnd) => {
    const pid = programOf(hwnd)
    return pid === owner(hwnd) ? [] : [/** @type {[number, string]} */ ([pid, text(GetWindowTextW, hwnd)])]
  }))
}

module.exports = { programInFront, storeApps }
