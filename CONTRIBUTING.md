# Contributing

Keylixir is under the [GPL, version 3 or later](LICENSE). By contributing, you agree that your work is published under the same license. Only bring in code from another project if its license allows it, and keep its copyright notice.

## Set the project up

You need Node.js 24 or later, and Windows to build the installer.

```
npm install
npx install-electron   # only if the Electron binary is missing
```

| Command | Effect |
|---|---|
| `npm run dev` | Interface alone on http://localhost:5183, with reloading. Game detection needs the app |
| `npm start` | Builds and opens the app |
| `npm run lint` | Looks for common mistakes in the code |
| `npm run typecheck` | Checks the types of the interface, the tests and the Electron side |
| `npm test` | Unit and functional tests |
| `npm run test:e2e` | Builds, then drives the whole app on the simulated keyboard |
| `npm run check` | All the checks above |
| `npm run screenshots` | Takes the pictures of the documentation again. For the French ones: `npm run screenshots -- docs/images/fr fr` |
| `npm run dist` | Builds the installer in `release/`, with its SHA-256. Publishes nothing |

GitHub runs them on every pull request, on Ubuntu and Windows, except the end-to-end tests: on its machines, the clicks of these tests stay blocked. They are only proven by `npm run check` on a Windows PC, which is required before a release. The checks of GitHub can also be started by hand: Actions > Checks > Run workflow.

A test about a movement does not wait for it: it moves the clock itself, with the fake timers of vitest or `page.clock` of Playwright. A fake keyboard that restarts, stays silent or changes identity is in `tests/e2e/keyboard.ts`.

## Which test to write

| Level | Where | For |
|---|---|---|
| Unit | `src/**/*.test.ts` | Bytes of a command, a rule, a text |
| Functional | `src/**/*.test.ts`, `tests/desktop.test.ts` | Several modules together on `MockKeyboard`, or real files on disk |
| End to end | `tests/e2e/*.spec.ts` | What a user does, in the real window |

Each end-to-end test opens its own copy of the app with an empty data folder. `app.programs('game.exe')` pretends that programs are running: `KEYLIXIR_TEST_PROGRAMS` names the file read instead of the Windows list. `KEYLIXIR_TEST_QUIET` keeps the windows of the tests on the second screen, if there is one, and without the focus. `KEYLIXIR_TEST_DIST` gives another folder for the page. `KEYLIXIR_TEST_UPDATES` is the address asked for a new version. The installed app ignores all four.

A test that looks for the window of the app must do so by its address, not with `getAllWindows()[0]`: this may be the card in the corner of the screen.

## Change the code

Read the [rules to know](docs/ARCHITECTURE.md#rules-to-know-before-changing-anything) first.

To add a setting:

1. Encode and decode it in `codec.ts`, with a test that compares the bytes, and say in `repeat.ts` whether it may be sent again.
2. Add the operation to `keyboard.ts`: `send`, or `sendAfterSave` if it changes profile or restarts the keyboard.
3. Simulate the answer in `mock.ts`.
4. Add the field to `backup.ts` if it belongs to the profile. If the format becomes incompatible, increase `version` and keep accepting the old one.
5. Add the control to its page, with `run` for writes.
6. Update `docs/PROTOCOL.md` and `CHANGELOG.md`.

Code, comments and documentation are in English. The README and the user guide also exist in French (`README.fr.md`, `docs/GUIDE.fr.md`): change both languages together. A comment gives a reason, not what the code already shows.

## Texts and languages

No visible text is written in the pages: they read `useText()`, and code outside React reads `text()`. An error meant for the user is an `AppError((m) => m.errors.…)`, translated when it is shown.

To add a language:

1. Copy `src/i18n/fr.ts` and translate it. The compiler reports any missing text.
2. Add it to `src/i18n/index.ts`.
3. Run `npm run screenshots -- some-folder xx` and check that nothing is cut off.

## Before a pull request

Always:

- [ ] `npm run lint`, `npm run build` and `npm test` pass. GitHub runs them again on the pull request, on Ubuntu and Windows.
- [ ] A test fails without the change and passes with it, unless only texts or documentation change. See [Which test to write](#which-test-to-write).
- [ ] `CHANGELOG.md` has a line under the next version if users will notice the change. The version itself is raised at the release, for several changes at once.

Depending on the change:

| It touches | Also needed |
|---|---|
| A page, the window, the tray icon, or anything in `electron/` | `npm run test:e2e` on a Windows PC |
| The order, timing or content of what is read from or written to the keyboard | The points concerned of the [list below](#test-on-a-real-keyboard), on a real keyboard |
| A visible text | Both languages, see [Texts and languages](#texts-and-languages) |
| A command of the keyboard | `docs/PROTOCOL.md` |

Without a Windows PC or the keyboard, open the pull request all the same and say what you could not check: it will be done before the merge or the release.

## Test on a real keyboard

The simulated keyboard does not imitate the firmware: it never restarts and saves at once. Before a release, save the four profiles in the app and export them, then check on a profile that does not matter:

- [ ] Connect, disconnect, unplug then plug in again
- [ ] A key changed, and kept after plugging the keyboard in again
- [ ] Rapid Trigger turned on for a key
- [ ] A colour and an effect changed, on the keys and the decor
- [ ] An advanced function saved, then removed
- [ ] A macro recorded and played
- [ ] Profile changed right after a setting: the setting is kept
- [ ] Polling rate changed: the keyboard comes back by itself
- [ ] Gamepad mode turned on, then off
- [ ] Profile saved in the app, changed, then loaded: it is back exactly as it was
- [ ] A game started and closed, with the window hidden
- [ ] A stroke painted then undone, on the keys and the decor
- [ ] Profile chosen from the icon next to the clock, with the window hidden
- [ ] Profile changed with Fn while the app is minimised: the card shows its name
- [ ] The same during a game in a borderless window: the game keeps the keyboard and the mouse
- [ ] A game started while a key is held: the card asks to release it, then the profile changes

The app refuses a firmware it does not know. To check a new one, first save the four profiles with the previous firmware, add the version to `src/session/firmware.ts` in a development copy, then go through the list. Also load a profile saved with the previous firmware: the app does not refuse it, so that an update never makes the saved profiles unusable. Keep the version there only if everything passes.

Do not try the factory reset without a backup of the four profiles.

## Release a version

1. Complete `CHANGELOG.md`: the section of the version becomes the text of the release.
2. `npm version x.y.z --no-git-tag-version`, then commit and push to `main`.
3. From this commit, with nothing left to commit: `npm run check` on a Windows PC. Everything must pass. GitHub does not run the end-to-end tests and cannot tell whether you did: whoever creates the tag answers for it.
4. Create the `vx.y.z` tag and push it. `release.yml` then checks, builds and prepares a **draft** release, which nobody else sees.
5. Download the installer of the draft, compare its SHA-256, install it over the previous version, check the number shown, then go through the [list above](#test-on-a-real-keyboard).
6. Publish the draft. If something is wrong, delete the draft and the tag instead, correct, and start again with a new version.

The file that was tried is then the one that users get. The app tells them of it within a day: it looks for the last release published, not for a draft nor a pre-release.

To try the workflow without preparing anything: Actions > Release > Run workflow. The installer is kept with the run for seven days.

Do not change `appId` or `productName` in `package.json` once a version has been published: Windows would install a second app instead of updating the first, and what is stored on the PC could be lost.

## Update the dependencies

`npm outdated` and `npm audit` show what to update. Electron matters most, because it contains Chromium. After updating it, test the connection on a real keyboard again.

The `overrides` in `package.json` give `electron-builder` 26 the corrected versions of `tar`, `minimatch` and `semver`, which it does not accept by itself. Remove them when `electron-builder` 27 is stable and installed: it asks for corrected versions itself. Then check that `npm audit` still reports nothing.

`koffi` is a native library, kept at an exact version: after updating it or Electron, run `npm test` on Windows, which reads the real list of programs with the Node.js of Electron.
