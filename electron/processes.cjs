/**
 * Names of the running programs, from the list Windows keeps for the Task Manager (Toolhelp).
 * A direct call takes a few milliseconds; starting `tasklist.exe` takes 300, too much to repeat during a game.
 */
const koffi = require('koffi')

const PROCESSENTRY32W = koffi.struct('PROCESSENTRY32W', {
  dwSize: 'uint32', cntUsage: 'uint32', th32ProcessID: 'uint32', th32DefaultHeapID: 'uintptr_t', th32ModuleID: 'uint32',
  cntThreads: 'uint32', th32ParentProcessID: 'uint32', pcPriClassBase: 'int32', dwFlags: 'uint32', szExeFile: koffi.array('char16', 260, 'String'),
})
const TH32CS_SNAPPROCESS = 2

const kernel32 = koffi.load('kernel32.dll')
const CreateToolhelp32Snapshot = kernel32.func('intptr_t __stdcall CreateToolhelp32Snapshot(uint32 dwFlags, uint32 th32ProcessID)')
const Process32FirstW = kernel32.func('bool __stdcall Process32FirstW(intptr_t hSnapshot, _Inout_ PROCESSENTRY32W *lppe)')
const Process32NextW = kernel32.func('bool __stdcall Process32NextW(intptr_t hSnapshot, _Inout_ PROCESSENTRY32W *lppe)')
const CloseHandle = kernel32.func('bool __stdcall CloseHandle(intptr_t hObject)')

/** By identifier. @returns {Map<number, string>} */
function processNames() {
  const snapshot = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0)
  if (Number(snapshot) === -1) throw new Error('The list of programs is not available')
  try {
    const entry = { dwSize: koffi.sizeof(PROCESSENTRY32W), th32ProcessID: 0, szExeFile: '' }
    const names = new Map()
    for (let more = Process32FirstW(snapshot, entry); more; more = Process32NextW(snapshot, entry)) names.set(entry.th32ProcessID, entry.szExeFile)
    return names
  } finally {
    CloseHandle(snapshot)
  }
}

module.exports = { processNames }
