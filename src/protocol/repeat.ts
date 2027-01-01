/**
 * What may be sent again when its answer does not come: the keyboard may have done it all the same.
 *
 * - `read`: changes nothing. Sent again at once.
 * - `setting`: gives a value to the whole keyboard, or to a profile that it names. Twice is the same as once: sent again at once.
 * - `profile`: gives a value to the active profile, which Fn may have changed meanwhile. Only `Keyboard.send` sends it again, once it has
 *   read the active profile.
 * - `once`: never sent again.
 */
export type Repeat = 'read' | 'setting' | 'profile' | 'once'

/** By the first bytes of the command. The third one only where it tells a reading from a write. */
const COMMANDS: Record<string, Repeat> = {
  '1,2': 'read',
  '2,1': 'once',
  '2,3,0': 'read', '2,3,1': 'read', '2,3,3': 'read', '2,3,2': 'setting', '2,3,4': 'setting',
  '2,4,1': 'read', '2,4,2': 'setting',
  '2,5,0': 'read', '2,5,1': 'read', '2,5,2': 'setting',
  // Opening and closing. Nothing tells whether the calibration is open, and the keyboard types nothing until it is closed.
  '2,6': 'setting',
  '2,8': 'read', '2,10': 'read', '2,11': 'read', '2,12': 'read', '2,14': 'read',
  // Nobody has checked whether these two are shared by the profiles: the stricter rule.
  '2,13,1': 'read', '2,13,0': 'profile',
  '2,16,1': 'read', '2,16,0': 'profile',
  '3,1': 'read', '3,5': 'read', '3,6': 'read', '3,4': 'profile',
  '4,1': 'read', '4,3': 'read', '4,2': 'profile',
  '5,1': 'read', '5,3': 'read', '5,2': 'profile', '5,4': 'profile',
  '6,1': 'read', '6,2': 'profile',
  '7,1': 'read', '7,3': 'read', '7,2': 'profile', '7,4': 'profile',
  '16,1': 'read', '16,2': 'setting',
}

/** A command that is not in the list is never sent again. */
export const repeatOf = ([family, sub, operation]: Uint8Array): Repeat =>
  COMMANDS[`${family},${sub},${operation}`] ?? COMMANDS[`${family},${sub}`] ?? 'once'

/** How many times the transport itself may send this command, out of `attempts`. */
export const attemptsOf = (command: Uint8Array, attempts: number) => (['read', 'setting'].includes(repeatOf(command)) ? attempts : 1)
