import type { DeviceInfo } from '../protocol/codec'

/**
 * Versions checked on a real keyboard. The protocol was found by observation: on another version, the same
 * bytes may mean something else, and nobody can judge that risk from a message. There is no way around it in
 * the app. Add one only after the list of CONTRIBUTING.md, "Test on a real keyboard".
 */
const TESTED = ['00390025 0.0.2.0']

export const isTested = ({ boardId, firmware }: DeviceInfo) => TESTED.includes(`${boardId} ${firmware}`)
