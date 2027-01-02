# Architecture

Electron shows a React interface that talks to the keyboard through WebHID. There is no server, account or driver to install. The only access to the network is the [search for a new version](#new-versions), which can be turned off.

```
Pages (src/pages)
  → useStore()            session state, writes, errors
  → Keyboard              operations: read the keys, change profile…
  → codec                 bytes ↔ values, no input or output
  → Transport             one command at a time, answers and retries
  → HidPort               real keyboard (WebHID) or MockKeyboard
```

What a web page cannot do goes through `window.desktop`, which `electron/preload.cjs` exposes: saved profiles, running programs, tray icon, card in the corner of the screen. In a plain browser (`npm run dev`) it does not exist, and `src/profiles/library.ts` uses local storage instead.

## Where to find what

| File | Role |
|---|---|
| `electron/main.cjs` | Window, single instance, HID access, `app://` protocol, requests from the page |
| `electron/preload.cjs`, `src/desktop.ts` | The bridge between both sides, and its types |
| `electron/files.cjs` | Writing a file safely, and one operation at a time |
| `electron/library.cjs` | Profiles saved in the app, one file each |
| `electron/calibration.cjs`, `src/session/calibration.ts` | Calibration of the keys: opened, closed, and closed again after a crash |
| `electron/loans.cjs`, `src/profiles/loans.ts` | Slots of the keyboard borrowed for a game: what they held, on disk, then the decisions |
| `src/profiles/borrower.ts` | Carries them out: copies the profile of a game into a borrowed slot, saves what changes there, puts the original back |
| `electron/startup.cjs`, `src/Crash.tsx` | What the user reads when the app cannot start, or when the page fails |
| `electron/trouble.cjs` | Errors once the app has started: `error.log`, the message when the page is gone, and what the next start says of a message that got no answer |
| `src/session/stopNotices.ts` | What the app says after it stopped without warning |
| `electron/calls.cjs` | Which calls of the page are accepted: from its main frame only, with texts of a limited length |
| `electron/page.cjs` | Which file an address of the page leads to, and what the page may load |
| `electron/games.cjs`, `electron/windows.cjs` | Running programs and the one in front, and the list to choose a game from |
| `electron/processes.cjs` | Names of the running programs, asked directly to Windows |
| `electron/background.cjs` | Tray icon and its menu of profiles, notification of a change that failed, window hidden on close, question before quitting, start with Windows |
| `electron/identities.json` | Accepted USB identities, read by both sides |
| `src/App.tsx`, `src/Welcome.tsx` | Navigation and page frame, and the page shown before a keyboard is connected |
| `electron/card.cjs`, `public/card.*` | Card in the corner of the screen while the app is out of sight: a window and a session of its own, which receives its text in its address |
| `src/card.ts`, `src/useProfileCard.ts` | What this card says, and when |
| `electron/updates.cjs`, `src/updates.ts`, `src/useUpdates.ts` | New versions: the question to GitHub, the rules without the page, then when to ask and what to say |
| `electron/repository.json` | Where the app is published, read by both sides |
| `src/useBackground.ts` | The choice to stay next to the clock, and to start with Windows |
| `src/useTrayProfiles.ts` | What the menu of the icon shows, and the change of profile asked from it: only the page talks to the keyboard |
| `src/useUnsaved.ts` | Changes not saved yet: the questions asked before leaving the page or quitting |
| `src/session/useSession.ts`, `src/session/connection.ts` | Connection, reconnection, expected restarts, polling rate |
| `src/session/restart.ts` | The restart of the keyboard after a change of polling rate: how long it is awaited, and the check that the rate was kept |
| `src/session/useWrites.ts` | What the pages read and write through: errors are said, and nothing goes to another profile than the one shown |
| `src/session/firmware.ts` | Keyboard versions checked, the only ones accepted |
| `src/profiles/useAutomation.ts`, `src/profiles/automation.ts` | Profile per game: link with React, then the rules, without React |
| `src/history.ts`, `src/lightHistory.ts`, `src/pages/Undo.tsx` | What can be undone, on the keys and on the lighting: one entry per gesture, fed after each successful write, then the buttons and the shortcuts. The lighting is read again before anything is undone |
| `src/profiles/collection.ts`, `src/pages/collection.ts` | All the saved profiles and the games in one file: its format and its checks, then the questions and the writing |
| `src/profiles/saveAll.ts`, `src/pages/saveAll.ts` | Saving every profile of the keyboard at once: the reading, slot after slot, then the writing in the app and what is said of it |
| `src/state.ts` | `Store` and `useStore()` |
| `src/drafts.ts` | Changes of Advanced and Macros that are not saved yet, kept by page and profile |
| `src/i18n/` | Texts in each language |
| `src/wait.ts` | A pause. It imports nothing, so that the protocol can use it too |
| `src/ui/ui.tsx`, `src/ui/feedback.tsx`, `src/styles.css` | Shared controls, messages in the corner (an error stays until it is closed) and confirmations, styles |
| `src/ui/brand.tsx`, `src/ui/brandPaint.ts` | The logo and its hidden game, and the same logo painted for the canvas of the bar |
| `src/ui/glassware.tsx` | Icons, and the small glasses that show a level or a colour |
| `src/ui/theme.ts` | Colour themes: the colours of the liquid and the tint of the greys |
| `src/ui/colour.ts` | Colours written as `#rrggbb`, and the ink that can be read on them |
| `src/liquid/` | The liquid, on its own: it knows neither the keyboard, the texts nor the pages, which only import its `index.ts` |
| `src/liquid/controls.tsx` | Buttons, fields and gauges that the liquid fills |
| `src/liquid/pour.tsx`, `src/liquid/select.tsx` | The liquid of a group of choices, which goes to the chosen one, and the menus, which use it too |
| `src/liquid/board.ts` | Two WebGL canvases, behind the page and behind the bar, that draw what moves there at rest: the panels, the grey shapes, the liquid of the buttons, sliders, choice groups and checkboxes, and the logo of the bar painted in 2D. Without WebGL, everything keeps its SVG drawing |
| `src/liquid/flow.ts` | Movement of every liquid: the waves shared by the controls, the logo and its fall, and their clock |
| `src/liquid/stream.ts` | The liquid that goes from the chosen button to the next one: shallow water in each button and the stream between them, without the page |
| `src/liquid/spill.ts` | The flask of the logo that falls and breaks |
| `src/liquid/calm.ts` | Reduced movement, asked by the system or in the settings |
| `src/board/board.tsx`, `src/board/stroke.ts` | The keyboard seen from above with its light, and the stroke of the brush over its keys. `src/board/` uses the controls of `src/ui/`, never the other way round |
| `src/board/fused.tsx`, `src/board/cells.ts` | The liquid shared by the selected keys that touch, and the places and outlines of the keys |
| `src/lesson/lesson.ts`, `src/lesson/demo.tsx` | Animated lessons (advanced functions, layers, sensitivity, macros): what happens at each moment, without the page, and how it is shown |
| `src/lesson/rules.ts` | Games and tournaments whose rules speak of the advanced functions, with their sources |
| `src/board/backlight.tsx` | Colours read from the keyboard, the light on the desk, and the keyboard lit by them on the pages other than Lighting |
| `src/board/light.ts` | The light of a key: its colour, and its strength as an opacity |
| `src/board/pace.ts` | How often these colours are read |
| `src/board/sides.tsx` | The two edges of the keyboard, for the Decor zone |
| `src/pages/loans.tsx` | The question about a borrowed slot whose content is not recognised |
| `src/profiles/balance.ts`, `src/pages/balance.tsx` | Colour correction and painted keys of a loaded profile: what was answered, then the questions and the reminder |
| `src/board/insist.ts`, `src/board/previewCuts.ts` | Colours that could not be read: new attempts, and the single message about them |
| `src/pages/reading.tsx` | How a page reads the keyboard and tries again, and what it shows while it is read, when it could not be, and in the place of a setting without an answer |
| `src/pages/functions.ts` | Rules of the advanced functions, without the page: how a new one starts, what prevents saving it, the other key of a pair, and the keys that lose theirs |
| `src/pages/common.ts` | What several selected keys have in common, for the sensitivity |
| `src/pages/presetValues.ts`, `src/pages/Presets.tsx` | Presets of the sensitivity: their values, fitted to the travel of each key, then the buttons and those of the user |
| `src/pages/recording.ts` | Recording of a macro from the keyboard: what each key adds to the actions, then the listening itself |
| `src/pages/GamepadMode.tsx` | The gamepad mode in the settings: its reading, its change and the restart of the keyboard that follows |
| `src/pages/zones.ts` | The lighting zones, without the page: the reading of the chosen one, the way back when it fails, and the writes, with the strokes of the brush gathered while the keyboard is busy, and what each gesture leaves to undo |
| `src/pages/Keys.tsx` | Groups the pages that share the key selection |
| `src/pages/Profiles.tsx` | Groups `KeyboardProfiles`, `SavedProfiles` and `Games` |
| `src/protocol/codec.ts` | Format of every report |
| `src/protocol/transport.ts` | Queue, retries |
| `src/protocol/keyboard.ts` | Operations on the keyboard |
| `src/protocol/keycodes.ts` | Groups of key codes, and the names that are the same in every language |
| `src/protocol/sizes.ts` | Width, height and travel of the keys |
| `src/protocol/repeat.ts` | Which commands may be sent again when their answer does not come |
| `src/protocol/backup.ts` | Saving, checking and restoring a profile |
| `src/protocol/mock.ts` | Simulated keyboard, for the demo and the tests |

## Rules to know before changing anything

- **The keyboard is the reference.** The app reads everything again on connection and at each profile change.
- **Saving is delayed.** The keyboard keeps a setting up to one second after receiving it. A command that changes profile, system, polling rate or gamepad mode must use `sendAfterSave`, or the last setting is lost.
- **The keyboard is deaf for a moment after a profile change.** `setProfile` holds the queue until it answers again (`requestThenProbe`). Without it, the next command is lost and costs a one-second timeout.
- **On a page, a write goes through `run`.** It waits for its turn, refuses if the active profile is no longer the one the page shows (`Session.generation`), shows the error and returns `false`. Not the one active when `run` is called: a page that is blocked takes the focus away from its field, which then commits what was being typed. Reads go through `read`.
- **Long operations hold `kb.exclusive`**, such as loading a profile or calibrating, so that a game cannot switch profile in the middle. It is not reentrant: do not call `run` inside an exclusive action. Calibration gives way as soon as `kb.wanted` is true.
- **An open calibration makes the keyboard mute**, even once the app is gone. A file (`electron/calibration.cjs`) says so before it opens, and goes away once the keyboard has answered that it is closed. Quitting waits for it, one second at most; after a crash, the next connection closes it (`src/session/calibration.ts`), and says so.
- **A message that got no answer is remembered** by the file `unanswered`, for the next start. It goes away five seconds after the answer: the Task Manager closes the windows, which answers for the user, just before it ends the app. Quitting removes it. No file says that the app is running: a power cut would then look like a crash.
- **The user can change profile on the keyboard itself** at any time. `kb.generation` then increases, and a restore stops instead of writing into the wrong profile.
- **A page survives a profile change.** It keeps the old values until the new ones arrive, to avoid a flicker.
- **The keyboard restarts** when the polling rate or gamepad mode changes. It then leaves the USB bus, may come back under another identity and refuse to open at first. `openReturning` retries for 15 seconds.
- **A lighting event can look like an answer.** Both start with `5, 1`, zone, block. `Keyboard.area` therefore reads each block until two answers in a row are the same.
- **An optional command goes through `optional`**: a firmware without it must not prevent the connection.
- **A closed connection stops everything at once**: what is under way or waiting fails with a `ClosedError`, about which nothing is shown, as the welcome page already says that the keyboard is gone.
- **Commands go one at a time.** Reading all the keys takes 232 of them, about 0.15 s at 8 kHz on the real keyboard: sending several together is not worth the risk.
- **Nothing is written to an unknown version.** `load` compares the board and the firmware with `src/session/firmware.ts` first. Otherwise the app does not connect, and offers no way around it.
- **Stored text may be damaged.** Settings then return to their defaults; a saved profile is left where it is and reported, never replaced by an empty one.
- **An invalid value is refused** by the codec, never truncated. An import is checked entirely before the first write, and only writes what differs. `checkFits` compares it with the keyboard itself: something missing is refused, never filled in, for a loading by hand as for a game.

## Profile per game

`electron/games.cjs` reads the Windows list of programs twice a second, only while the app's list contains a game. `electron/processes.cjs` asks Windows directly, through the koffi library: about 4 ms, against 300 for the `tasklist` command. `electron/windows.cjs` asks which window is in front (0.05 ms) and whose it is. The window of an app of the Microsoft Store belongs to `ApplicationFrameHost.exe`: the app itself is looked for inside. Only names, titles and identifiers are read: no game is opened, and nothing is read from its memory or injected. When the list or the window in front cannot be read, the first failure in a row is recorded in `error.log`, and the page says so after five. Without the window in front, the games still count when they start.

The **last game used** decides (`orderOfUse`). A game counts as used when it starts, or after half a second in front, seen at the second reading in a row at the earliest. One that starts behind the game being played waits for its turn. The desktop, the app and any other window change nothing, on purpose: the active profile is kept without power, so each change is most likely a write to the permanent memory of the keyboard.

`GameSwitcher` acts only when another game takes over or the last one closes, so a profile chosen by hand during a game stays. What was loaded is remembered across restarts of the app, so that the default profile also comes back if the game closed while the app was not running.

The keyboard holds four profiles. A profile saved in the app therefore borrows the place of one of them, never the default one. `chooseSlot` takes a free one first, then the one that disturbs the least. `Borrower` follows these rules:

- **What the slot held is on the disk before the first write**, and is only deleted once it was read again in the keyboard. A cut at any moment is caught up at the next connection, before any game may change anything.
- **What is not recognised is never overwritten.** If the slot was changed elsewhere meanwhile, the page asks the user, without a window over the game.
- **A slot is written to only while it stays active since the app chose it** (`enter`), also while something is saved on the disk in between: Fn may change the profile at that moment.
- **A factory reset is not a change made by the user.** The keyboard does not announce one made with its own keys. It is recognised by the name of the slot: a reset gives back the factory one, which no copy leaves there (`nameInSlot`, `wasReset`).
- **Changes made during a game belong to its saved profile.** They are saved 2 s after the last one, and once more before the original comes back, for those made with Fn. A colour correction that was left out is not one of them, nor is another profile that the user loads by hand.
- **What is painted is never written nor compared.** The four profiles of the keyboard share it, see [PROTOCOL.md](PROTOCOL.md): one game would change it for the others, and it would then pass for a change made by the user. The saved profile keeps its own, for a loading by hand.
- **The slots are given back** when the last game closes, when the user leaves the keyboard or the app (10 s at most), and before the saved profile is deleted or the key mode changes: only the keys of the current mode can be written.

## Out of sight

While the window is minimised or hidden (`away()` in `electron/main.cjs`), its messages are seen by nobody. Two ways replace them:

- **The card** (`electron/card.cjs`) for the moment: the active profile, a failure, keys to release. The page says what to show each time, and the main process drops it when the window is in sight. The last card wins, except that the profile found after a failure does not hide this failure.
- **The Windows notification** (`tell` in `electron/background.cjs`) for a failure only, for whoever missed the card. The installed app gives Windows its identifier, the same as its shortcut: without it, Windows shows nothing.

Rules to keep:

- **The card is an ordinary window.** It is not seen over a game in exclusive full screen. Nothing may be injected into a game to get around this: anti-cheat software may punish the user.
- **It never takes the focus or a click**: `focusable: false`, `showInactive`, `setIgnoreMouseEvents`. A game would lose the keyboard.
- **It must not outlive the main window**: the app only quits once no window is left.
- **`BrowserWindow.getAllWindows()` begins with the last window made**, which may be the card. The main process keeps the main window by name; a test looks for its address.
- **Being covered by another window does not count**: Electron does not tell it.
- **`change` takes a `failed` callback** for a change that nobody may be watching. It is not called when the keyboard is unplugged.

## New versions

The main process asks the API of GitHub for the last release (`electron/updates.cjs`). The page decides when, and what to do with the answer (`src/useUpdates.ts`): 30 seconds after the start, then once a day at most. A question without an answer does not count.

- **Nothing about the user is sent.** By default, Electron would give the name and the version of the app and the language of the PC: the request replaces both headers. It has no cookie.
- **The answer is not trusted.** Only a version written `x.y.z` is taken from it, and the address that is opened is built by the app.
- **The last release may be older than this version**: numbers are compared.
- **Nothing is downloaded.** The installer is not signed: the user gets it from its page.
- **The tests never ask GitHub**: `KEYLIXIR_TEST_UPDATES` gives another address, where nobody answers unless a test does.

## Security

- The window is isolated: `contextIsolation`, `sandbox`, no Node.js in the page.
- The card has a session of its own, in memory, without any permission or bridge: its text comes in its address and is written as text, never as HTML.
- Requests from the page are only accepted from `app://keyz`, and their content is checked.
- Only HID access is allowed, for `app://keyz` and the USB identities of the list.
- The page contacts no site. The main process only contacts GitHub, see [New versions](#new-versions).
- The page only loads its own files (content security policy). `https` links open in the browser.

## Data kept on the PC

In `%APPDATA%\Keylixir`:

| Name | Content |
|---|---|
| `profiles` | One JSON file per saved profile |
| `loans` | What the slots borrowed for a game held, until it is put back |
| `calibration` | Keyboards whose calibration is open, or was cut short |
| `error.log` | Errors |
| `unanswered` | An error message has not been answered yet |

The rest is in the local storage of the app:

| Key | Content |
|---|---|
| `keyz-auto-connect` | Reconnect on start |
| `keylixir-language` | Language chosen; otherwise that of Windows |
| `keylixir-automation` | Games with their profile, default profile, and whether switching is on |
| `keylixir-white-balance` | Colour correction to use for each saved profile that a game loads |
| `keylixir-loaded-game` | Game whose profile is loaded |
| `keylixir-background` | Keep running when the window is closed |
| `keylixir-update-check` | Search for new versions turned off |
| `keylixir-updates` | Date of the last answer, last version published, and the last one told |
| `keylixir-card` | Card of the active profile turned off |
| `keylixir-live-colours` | Live preview turned off |
| `keylixir-presets` | Presets of the sensitivity saved by the user |
| `keylixir-calm` | Reduced animations |
| `keylixir-theme` | Colour theme, unless it is the first one |

The demo uses its own keys for the games, the colour correction and the presets, ending in `-demo`. In a plain browser, `keylixir-library` holds the saved profiles.

## Deliberate choices

- **No Xbox gamepad mode**: the keyboard takes the identity `31E3:1320`, for which Windows found no driver (code 28), even in compatibility mode. The app can still leave this mode, and still shows keys that hold an Xbox button.
- **A backup only holds the active system**: the keyboard leaves Mac mode after about 50 ms, and later writes would go to the Windows keys.
- **No duration for TGL**: the field exists in the protocol, but no effect was observed.
- **No firmware update**: a mistake could make the keyboard unusable.
- **The old names `keyz-…` remain** in the backup format and in a few storage keys, so that existing files and settings stay readable.
