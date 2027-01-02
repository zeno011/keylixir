# Keyboard protocol

This document only serves to make software compatible with this keyboard. It contains no code from the manufacturer.

Description drawn from two sources: reading the code that the official website sends to the browser, and measurements on a KEYZ ELITE 400 HE BW (firmware 0.0.2.0). It is not documentation from the manufacturer. **`src/protocol/codec.ts` is the reference** if they differ.

## Exchanges

- HID collection: usage page `0xFFB0`, usage `1`, report ID `0`, 64-byte reports.
- Byte 0: family. Byte 1: subcommand. The answer repeats both. That of `5, 1` also repeats the zone and the block (bytes 2 and 3). That of `2, 3` repeats the operation (byte 2) and, for a name, the profile (byte 3); checked on the keyboard for the five operations.
- The other readings, measured on the keyboard (more than 4000 questions): `3, 1`, `3, 6`, `4, 1`, `4, 3`, `5, 3`, `6, 1` and `7, 3` repeat bytes 2 and 3; `3, 5`, `7, 1` and all those of family 2 repeat byte 2; `16, 1` repeats nothing more. Answers take 0.6 ms (median), 7.3 ms at most. What the writes repeat has not been measured.
- One command at a time. Without an answer within a second, the app tries again, three times at most, if the command allows it. The keyboard may have done what it was asked, and only its answer be lost. `src/protocol/repeat.ts` classes every command:
  - **Readings**, and **settings of the whole keyboard** or of a profile they name (active profile, profile name, system, polling rate, gamepad mode, calibration): sent again at once. They set a value, so twice is the same as once.
  - **Writes in the active profile** (keys, performance, lighting, advanced functions, macros, and also `2, 13` and `2, 16`, as nobody has checked whether the profiles share them): the active profile is read first, and nothing is sent again if it has changed.
  - **Factory reset**: sent once only.
- Little-endian integers, distances in µm, colours in blue, green, red order.
- Matrix of 6 rows and 21 columns, four layers.

The active profile is kept without power: chosen, then the keyboard unplugged and plugged in again, it is still active (tried twice, with two profiles). A change of profile is therefore most likely a write to the permanent memory. Its endurance is not known: the app must not change profile often by itself.

The keyboard also sends reports by itself: `2, 3` (profile changed) and `5, 1` (lighting changed). It does not send `2, 3` when the app asked for the change. With Fn, it sends it even if the profile chosen is already the active one. A spontaneous `5, 1` has the same 64 bytes as an answer: zone, block, then the new values. Captured with the brightness, effect and colour shortcuts (block 0 of both zones). Nothing tells them apart, and the official website does not try. While it sends them in a burst, it may leave a question without an answer (6 of 5252 readings, with the shortcuts pressed quickly): the app asks again after one second.

While it writes a profile, the app checks just before each report that the profile has not changed. A report already sent when Fn is pressed cannot be stopped, nor one sent before the keyboard has said that the profile changed: it may land in the other profile. This risk is accepted. The change is not always announced: a write left without an answer, or an unrequested `16, 1`, makes the app read the active profile before it sends anything again. Seen on the keyboard before this check: three writes had landed in the other profile.

## Commands

"1/2" means 1 to read and 2 to write.

| Bytes | Role |
|---|---|
| `1, 2` | Model, board, firmware. Checked: board `00390025`, firmware `0.0.2.0` |
| `2, 1` | Factory reset |
| `2, 3` | Profiles: count (0), read or change the active one (1/2), read or write a name (3/4) |
| `2, 4` | System: 0 Windows, 1 Mac |
| `2, 5` | Polling rate: list (0), read or write (1/2). 0 = 8 kHz … 6 = 125 Hz |
| `2, 6` | Calibration: 0 opens, 1 closes |
| `2, 8` | Lighting zones |
| `2, 10` and `2, 11` | Double lighting, number of LEDs under the space bar |
| `2, 12` | Rapid Trigger precision, in µm (10, so 0.01 mm) |
| `2, 13` | Lighting timeout, in minutes: **1 to read, 0 to write** |
| `2, 14` | Macro capacity: how many (4), then how many actions in all (112). Reading another macro answers 255 instead of its number |
| `2, 16` | Phantom press protection: **1 to read, 0 to write** |
| `3, 1` and `3, 4` | Read a row of keys, write a key |
| `3, 5` and `3, 6` | Shape of the keys, factory keys |
| `4, 1` and `4, 2` | Read or write the performance of a key |
| `4, 3` | Live measurements: 0 raw, 1 travel, 2 calibration, 3 state (0 free, 2 held; 9073 readings compared with Windows) |
| `5, 1` and `5, 2` | Read or write a lighting zone: settings (0), palette (1), correction (2) |
| `5, 3` and `5, 4` | Read or write the colours per key, 15 per report |
| `6, 1` and `6, 2` | Read or write an advanced function |
| `7, 1` to `7, 4` | Macros: read or write the mode, then the actions, 15 per report |
| `16, 1` and `16, 2` | Gamepad mode: 0 off, 1 Xbox, 2 classic |

## Key codes

A code is 16 bits long. Names are in `src/protocol/keycodes.ts` and `src/i18n/`.

| Codes | Content |
|---|---|
| `0x0000`, `0x0001` | None, transparent (takes the layer below: on Fn2, the action of Fn, tried once with one key) |
| `0x0004` to `0x00E7` | HID keyboard usages |
| `0x1000` to `0x1FFF` | Combination: `0x1000`, modifiers on bits 8 to 11, key |
| `0x2000` to `0x2FFF` | Media |
| `0x4000` to `0x4FFF` | Mouse |
| `0x5000` to `0x5FFF` | Xbox gamepad |
| `0xC000` to `0xDFFF` | Classic gamepad |
| `0xF100` to `0xF103` | Layers |
| `0xF200` to `0xF2FF` | Control: reset, system, profiles |
| `0xF300` to `0xF3FF` | Lighting |
| `0xF500` to `0xF50F` | Macros 1 to 16. This keyboard only has the first 4, see `2, 14` |

`0xFF02` is Alt + Tab according to the manual. `0xFF00`, `0xFF01` and `0xF20B`, present on the factory Fn layer, remain unexplained.

## Observed behaviour

- **Saving**: between 0.05 and 1 s after the write. The app waits 1.5 s before a profile change or a restart.
- **Profile change**: answered within 10 ms, but the command sent right after is ignored.
- **Key held during a profile change**: if it has the same code in both profiles, it stays held and is released normally. If its code is another one in the new profile, its release never reaches Windows: the key stays stuck. The app therefore waits until no key is held. The same happens to a key that is rewritten (`3, 4`) while it is held, three times out of three, or whose advanced function is added or removed (`6, 2`), four times out of four: the app waits until that key is released, or both keys of a pair. Writing its sensitivity (`4, 2`) while it is held does no harm. Nothing can be done for a change made with Fn. Typing during 19 changes lost no key.
- **Profile change with Fn**: what is asked at that moment is left without an answer. Under continuous readings, 2 changes out of 6 were announced by an unrequested `16, 1` (gamepad state) about 20 ms later instead of `2, 3`: the app then reads the active profile.
- **Release point**: whatever is written in `4, 2`, the keyboard keeps the actuation point instead, with or without Rapid Trigger (six pairs of values tried on firmware 0.0.2.0). The official website does not offer it. The three distances of Rapid Trigger are kept.
- **Fn held**: after a profile change, the layer key must be released and pressed again before it works in the new profile.
- **Polling rate change**: the keyboard restarts. The rate is shared by all profiles.
- **Gamepad mode change**: about one second off the USB bus, 3 to 9 seconds before the connection is fully back.
- **Mac mode**: the keyboard goes back to Windows mode after about 50 ms.
- **Decor LEDs**: 30, around the keyboard. 1 to 15 go from the front to the back of the left side, 16 to 30 from the back to the front of the right side. Found by painting them one by one; the keyboard does not give their place.
- **Colours**: reading returns the painted colours and, for other LEDs, the colour the effect shows at that moment.
- **Painted keys**: one painting for the whole keyboard, the same in its four profiles, whereas the effect and its colours belong to each profile. Seen on firmware 0.0.2.0: keys painted in one profile show in the three others, also when the profile is changed three seconds later, and so do the LEDs of the Decor.
- **Calibration** (`2, 6, 0`): while it is open, the keyboard types nothing, even once the connection is closed, and also after a new one. `2, 6, 1` or unplugging the keyboard ends it; `2, 6, 1` changes nothing when it is already closed. Opening it puts `4, 3, 2` back to 1 for every key; a key pressed all the way then goes to 2 and stays there until the next opening or unplugging. With no key pressed, nothing tells whether it is open. Opening and closing it, and pressing keys all the way meanwhile, left the state, range and coefficient of the 98 keys (`4, 1`) unchanged. Not checked: a key pressed only halfway while it is left open, the shortcuts with Fn, and whatever the keyboard keeps of the calibration without showing it in `4, 1`.
- **Factory reset**: erases the four profiles with their names, macros, colour correction and calibration of the keys. Checked with the button of the official website; the sleep delay, phantom press protection and polling rate were the same before and after. The profiles are then named `Profile 1` to `Profile 4`, and hold the same settings. Not checked: the same reset with Fn + Esc.
- **Answer to the factory reset**: after 325 ms, with the command `2, 1` of the app (one measurement, firmware 0.0.2.0). The keyboard stays on the USB bus, goes back to profile 1, sends an unrequested `16, 1`, and answers the next reading at once.
- **Colour correction**: 50, 25, 25 (red, green, blue) in both zones after a factory reset. At full brightness, red at 101 makes white turn blue: 255 × 101 / 100 no longer fits in a byte. The app stops at 100.

## USB identities

| Identity | Observation |
|---|---|
| `1CA6:3925` | Normal mode and classic gamepad |
| `31E3:1320` | Xbox gamepad, no Windows driver |
| `1CA6:3926`, `2C08`, `2C09`, `2C0B`, `2C0C` | Accepted by the official website, never met |

## Files of the official website

The app does not read them: they are encrypted with a key that belongs to the website. Loaded on the website, a file is written to the keyboard, where the app reads it like any profile.
