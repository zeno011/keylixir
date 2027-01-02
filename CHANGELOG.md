# Changelog

## 1.0.3 (2 January 2027)

- A factory reset with the keys of the keyboard (Fn + Esc) during a game no longer replaces the saved profile of this game: when the game closed, the factory settings were saved in it without a word. The app now leaves it as it was, and asks what the borrowed place should hold.
- Changing profile with Fn at the very moment a game starts or closes can no longer overwrite the profile just chosen. It took a press within a few thousandths of a second. The app now stops and says so.
- A saved profile that has the same name as the place it borrows, “Profile 2” for example, shows as “Profile 2 (copy)” on the keyboard during the game.
- The Profiles page is simpler: only the main actions stay in sight, and the others are in menus with three dots. “Update” is now “Replace with the active profile”.
- Nine lighting effects have a new name, in both languages. The effects themselves and your profiles do not change.
- The title bar of Windows is gone: the top of the window has the colour of the app, and keeps the buttons of Windows. Drag it to move the window.
- New logo and icon: a round potion bottle with a cork. The conical flask looked like the one in the logo of The G-Lab, and the app must not pass for an official one.
- The icons of the menu come from the workshop of an alchemist, filled with the colours of the theme.
- The welcome page and **Settings → Information** say that the app is an independent project, not affiliated with The G-Lab.
- Electron, on which the app is built, goes to version 45.8.3, with fixes of its browser engine.

## 1.0.2 (1 January 2027)

- The keyboard only has one painting for its four profiles: what is painted in one of them shows in all of them. The app took it for a part of each profile. It now says so on the Lighting page, and asks before a profile loaded by hand changes the painted keys.
- Games no longer change the painted keys. With several games, those of one could stay in the keyboard, or be saved in the profile of another.
- While the travel of the keys is tested, the keys pressed no longer act on the page: with Enter held down, the test stopped and started again in a loop.
- A backup in which a key, a lighting zone or a macro is missing is refused before anything is written, and the app says what is missing. Before, the rest was written, and the keyboard kept a mix of two profiles without a word. The same goes for the saved profile of a game: no place is borrowed for it. The backups made by the app are complete: nothing changes for them.
- When the keyboard announces a mode that is neither Windows nor Mac, the app stops instead of taking it for Windows.
- The part of the app that reaches the computer only answers the main frame of its own page, and limits the length of every text it receives from it. No way to misuse it was known.
- The simulated keyboard, used by the demo and the tests, answers like the real one in five more cases: precision of Rapid Trigger, release point, Mac mode, factory reset and painted keys. Nothing changes with a real keyboard.

## 1.0.1 (31 December 2026)

First public version. Keylixir sets up the **KEYZ ELITE 400 HE** keyboard on Windows, without a browser, in English and French.

- **Lighting**: effects, colours, key by key painting, with undo and redo
- **Key map** on four layers, **sensitivity** with Rapid Trigger and presets, **advanced functions** (SOCD, RS, DKS, MPT, MT, TGL, END), **macros** and **calibration**
- **Profiles**: the four of the keyboard, and as many as you like saved in the app
- **Games**: the keyboard takes the profile of the game you are playing
- **Next to the clock**: change profile from the icon, and see the active one in the corner of the screen
- The README and the user guide are in English and [in French](https://github.com/zeno011/keylixir/blob/main/docs/GUIDE.fr.md)

Only checked on a KEYZ ELITE 400 HE BW with firmware 0.0.2.0, on Windows 11. With another firmware, the app does not connect. Before your first changes, open **Profiles** and click **Save all the profiles**.

Independent project, not affiliated with The G-Lab.

The versions below were not published: they tell how the app was made.

## 1.0.0 (31 December 2026)

Prepared, then replaced by 1.0.1 before its publication. What 1.0.1 changed:

- Key map: only the macros that the keyboard has are offered. The list went up to 16, while the keyboard has 4. A key that holds one of the others says so.
- Key map: Calibrate, Lock Win and Mac mode are no longer offered. Task view replaces Mission Control. A key that already has one of them keeps it.
- Key map: giving Factory reset to a key asks for a confirmation.
- Key map: on Fn2 and Fn3, a transparent key shows the action of the layer right below, which is the one it does. It showed the one of the Main layer.
- Key map: Transparent is no longer offered on the Main layer, and the meaning of each layer choice is shown under the choices.
- Key map, Advanced and Macros: the keys to choose from are in small groups, letters from A to Z.
- The simulated keyboard has 4 macros and 112 actions, like the real one.

## 0.12.128 (30 December 2026)

- The app tells you once when a new version exists, never during a game. It installs nothing by itself: the link opens the page of this version. **For this, it now asks GitHub over the internet, once a day at most.** GitHub then sees your IP address, like any website. Nothing is sent about you, your keyboard or the version you have. **Settings → Information → Tell me about new versions** turns it off. Everything else still works without a connection.
- Settings: "Check now", and a link to all the versions. The same link is given when the keyboard has a firmware that is not supported yet.
- The installer is now called `Keylixir-Setup-x.y.z.exe`, without spaces.

## 0.12.127 (30 December 2026)

- While the app is minimised or next to the clock, a small card in the corner of the main screen shows the profile that has just become active. It also says when the profile of a game could not be loaded, and when a change waits for keys to be released. **Settings → Display → Show the profile when it changes** turns it off. It cannot be seen over a game in exclusive full screen.
- A game whose profile could not be loaded is also told by a Windows notification, and so is a change that failed while the app was minimised, no longer only hidden.

## 0.12.126 (30 December 2026)

- The icon next to the clock lists the profiles of the keyboard: right-click it to change profile without opening the window. If the change fails while the window is hidden, Windows shows a notification.
- Profiles: "Keep running when the window is closed" and "Start with Windows" can be turned on without having added a game.

## 0.12.125 (30 December 2026)

- Lighting: "Undo" and "Redo", also with Ctrl+Z and Ctrl+Y. A stroke is taken back at once, and so are "Clear all", an effect, a slider, a colour or the colour correction. Each page only undoes its own changes.

## 0.12.124 (25 December 2026)

- Lighting: a single button, "Paint", replaces "View", "Brush" and "Eraser". It is off at first. While it is on, the left button of the mouse paints and the right one erases, also by sliding; with the keyboard, Delete erases. Choosing the colour no longer starts painting.

## 0.12.123 (25 December 2026)

- Key map and Sensitivity: "Undo" and "Redo", also with Ctrl+Z and Ctrl+Y, for the last 50 changes of the profile shown. Changing profile empties the list.

## 0.12.122 (25 December 2026)

- Sensitivity: presets set all the selected keys at once. Three are ready-made, and you can save your own.

## 0.12.121 (25 December 2026)

- Profiles: "Export everything" makes one file with all the saved profiles and the games. "Add a file" reads it, on another PC for example, without replacing anything.

## 0.12.120 (25 December 2026)

- Profiles: "Save all the profiles" copies the four profiles of the keyboard into the app at once. Those that are already saved as they are are not copied twice.
- The factory reset offers to save them all first, and erases nothing if one of them cannot be saved.

## 0.12.119 (25 December 2026)

- On the Sensitivity page, holding the button and sliding over the keys selects them. A slide that starts on a selected key removes them instead.

## 0.12.118 (25 December 2026)

- On the Sensitivity page, keys that do not have the same values are shown as "Mixed", with the lowest and the highest one, instead of the values of the last key. The same goes for Rapid Trigger.
- A value can be given to all the selected keys even when the last one already has it.
- Only the keys whose sensitivity changes are written, to spare the memory of the keyboard.

## 0.12.117 (25 December 2026)

- On the Lighting page, a click on the keyboard no longer paints until the brush or the eraser is chosen. The page opens on the new choice "View", and comes back to it after a change of profile.

## 0.12.116 (25 December 2026)

- Six new colour themes in Settings: Lagoon, Aurora, Citrus, Nectar, Grenadine and Amethyst.

## 0.12.115 (25 December 2026)

- The licenses of the libraries used by the interface, such as React, are installed with the app.
- The README says that the name and the logo of Keylixir are kept for the original app.

## 0.12.114 (25 December 2026)

- Keylixir is now under the GNU General Public License, version 3 or later, instead of the MIT license. Its text is installed with the app.

## 0.12.113 (25 December 2026)

- The reading and the writing of the lighting are separated from its page. Nothing changes in the app.

## 0.12.112 (25 December 2026)

- The gamepad mode is separated from the other settings in the code. Nothing changes in the app.

## 0.12.111 (25 December 2026)

- The recording of a macro is separated from its page and has its own tests. Nothing changes in the app.

## 0.12.110 (25 December 2026)

- The rules of the advanced functions are separated from their page and have their own tests. Nothing changes in the app.

## 0.12.109 (24 December 2026)

- Macros, Lighting and the gamepad mode share the code that reads the keyboard and tries again. Nothing changes in the app.

## 0.12.108 (24 December 2026)

- The code of the window is separated from the one that writes to the keyboard and from the questions about unsaved changes. Nothing changes in the app.

## 0.12.107 (24 December 2026)

- The code of the logo, of the small glasses and of the liquid menus is sorted by subject. Nothing changes in the app.

## 0.12.106 (24 December 2026)

- The code that draws the keyboard is separated from the sliders, switches and other controls. Nothing changes in the app.

## 0.12.105 (24 December 2026)

- Small pieces of code that were written several times, such as the sizes of the keys, now exist once. Nothing changes in the app.

## 0.12.104 (24 December 2026)

- The source files are sorted into folders. Nothing changes in the app.

## 0.12.103 (24 December 2026)

- When the keyboard does not give its polling rate after its restart, the app no longer says that the new rate was not kept. The Settings page says that it is missing, with a way to ask for it again.

## 0.12.102 (24 December 2026)

- When the keyboard could not be read after the restart of a new polling rate, the app no longer says later, about another keyboard or the demo, that this rate was not kept.

## 0.12.101 (24 December 2026)

- The liquid of the buttons, fields, sliders and gauges is drawn by one shared piece of code instead of five copies. Nothing changes on the screen.

## 0.12.100 (24 December 2026)

- A message that follows another one by about 2.5 seconds, for example when changing game, no longer vanishes before it can be read.

## 0.12.99 (24 December 2026)

- The tools that build the installer use corrected versions of three packages with known security flaws. The app itself did not contain them, and works as before.

## 0.12.98 (24 December 2026)

- A saved profile deleted at the very moment its game ends no longer delays the return of the profile that the keyboard held before.

## 0.12.97 (23 December 2026)

- A saved profile that is renamed while its content is being saved, by "Update" or at the end of its game, keeps its new name.

## 0.12.96 (23 December 2026)

- A saved profile is no longer damaged, and keeps its new content, when two changes reach it at the same moment, for example a new name at the end of its game.
- A saved profile whose file has no date no longer shows "Invalid Date".
- Stricter rules for what the page may load, and no developer tools in the installed app.

## 0.12.95 (23 December 2026)

- The live preview comes back by itself when the keyboard stopped answering for a moment. A message says so only if it lasts, and goes away with the return of the colours.

## 0.12.94 (23 December 2026)

- Sensitivity: without a selected key, the page asks for one instead of showing empty sliders.
- Macros and Lighting: the page says that it is being read. If it could not be, it says so, with a button to try again.
- Settings and Lighting: a setting that the keyboard did not give is said, with a way to ask for it again, instead of being left out.
- A profile is no longer saved without the sides of the keyboard when the keyboard does not give its list of lights: the save fails and says so.

## 0.12.93 (23 December 2026)

- Errors stay in the corner of the window until they are closed, instead of going away after 7 seconds. Several can be there together.
- The messages after a crash and the errors of the welcome page are shown there too.
- A remark, such as a game already in the list, no longer looks like an error.

## 0.12.92 (23 December 2026)

- A dim LED no longer darkens the keyboard shown on screen: its light becomes transparent.

## 0.12.90 (23 December 2026)

- If the app stops while an error message is on the screen, the next start says what happened, what was kept and what was lost.
- After a calibration cut short, the app says that the keyboard works again, or what to do if it does not answer.
- These lines stay until they are closed.

## 0.12.89 (23 December 2026)

- Quitting the app during a calibration no longer leaves the keyboard unable to type. After a crash, the next connection brings it back.
- Closing the window during a calibration ends it when the app stays next to the clock.
- The Calibration page says that the keyboard types nothing meanwhile.

## 0.12.88 (23 December 2026)

- A value being typed when Fn changes the profile is no longer written to the new profile. The field shows the value of the keyboard again.
- If the keyboard changes profile without announcing it, the page is read again after the refused change.

## 0.12.87 (23 December 2026)

- Each time the open programs or the window in front can no longer be read, `error.log` says why, not only the first time.

## 0.12.86 (23 December 2026)

- Games: the app also says when the window in front can no longer be read.

## 0.12.85 (23 December 2026)

- Games: the profile of the game you go to comes after half a second in front instead of a second.

## 0.12.84 (23 December 2026)

- Games: with several games open, the keyboard takes the profile of the one you are playing, after a second in front, instead of the last one started. The desktop and the other programs change nothing.
- Going back to a game that is already open shows no message.
- Apps of the Microsoft Store can be chosen as games. The touch keyboard of Windows is no longer offered.
- The app says when the open programs can no longer be read, instead of silently not following the games.

## 0.12.83 (22 December 2026)

- Games: a colour correction changed during a game is saved in its profile, even when the game had started with the one of the keyboard.
- A change made with Fn during a game is no longer lost when its profile is copied again after your answer about the colour correction.
- Quitting during a game also puts everything back when the page is slow to answer.

## 0.12.82 (22 December 2026)

- Games: the page says what the default profile is for. The first game added makes the active profile the default one.

## 0.12.81 (22 December 2026)

- Games: choose a profile in a single list, whether it is on the keyboard or in the app. The app finds a place for a saved profile by itself, and puts back what that place held when the game closes. **Receives saved profiles** is gone.
- What you change during a game is saved in its profile.
- If the app is cut short during a game, the keyboard gets its profile back the next time. If it was changed elsewhere meanwhile, the app asks before writing.
- Quitting the app or disconnecting the keyboard during a game first puts everything back.

## 0.12.80 (22 December 2026)

- Groundwork for the profiles of games, nothing changes yet: the app will be able to borrow a place in the keyboard, and to put back what it held, even after a power cut.

## 0.12.79 (22 December 2026)

- An advanced function is only added or removed once its key is released, or both keys for a pair. Changed while it was held, the key stayed stuck until it was pressed again.

## 0.12.78 (22 December 2026)

- A key is only rewritten once it is released, when a profile is loaded or when it is changed in the key map. Rewritten while it was held, it stayed stuck until it was pressed again.

## 0.12.77 (22 December 2026)

- The app only changes profile once no key is held. A key held at that moment, and that does something else in the new profile, stayed stuck until it was pressed again: a character could keep walking. It asks to release the keys if the wait lasts.
- Macros: a key that cannot be recorded is only refused when it is pressed, no longer when it is released.

## 0.12.76 (22 December 2026)

- Sensitivity: a setting changed while the previous one is still being written no longer undoes it on the other keys.
- Key map: two quick changes on two layers of a key are both shown.
- Macros: the release of a key pressed before the recording, such as Enter on the button, is no longer recorded.

## 0.12.75 (22 December 2026)

- An answer of the keyboard that comes late is no longer taken for the answer to the next question: a row of keys, a colour or a macro could have been read in the place of another one, also in a backup.
- When the number of macros cannot be read, the app says so instead of showing 16, of which the keyboard only has 4.

## 0.12.74 (22 December 2026)

- The app no longer keeps the previous pages in memory each time it connects to the keyboard again. After six connections in the demo: 702 elements held instead of 3226, and none of the 12 drawing surfaces of the graphics card.

## 0.12.73 (22 December 2026)

- When you disconnect, the app first lets what it is doing with the keyboard end, for one second at most. During a calibration, the keyboard was never told to leave it, and a setting being written could be cut.

## 0.12.72 (22 December 2026)

- **One polling rate per profile** is gone: the keyboard has a single rate for all its profiles, chosen in Settings. Changing profile no longer makes the keyboard restart. The keyboard keeps the rate it has when you update; if you used two rates, you now change it by hand.

## 0.12.71 (22 December 2026)

- Games: the keyboard profile that receives the saved ones can no longer be the default profile, or the one of another game, which was then replaced. If your settings had this conflict, the app says so in Games and asks you to choose that profile again. When every profile is in use, it says how to free one.
- When Fn changes the profile just as a saved one starts loading, nothing is written. The new active profile used to be replaced, without a message.

## 0.12.70 (22 December 2026)

- The live preview reads the colours 10 times per second instead of 30 while they do not change, and goes back to 30 at the first change. Measured on the keyboard, on the Lighting page: 11.4 % → 7.8 % of one processor core with a fixed colour, 14.3 % → 12.7 % with an effect that reacts to the keys. Effects that keep moving are read as often as before.

## 0.12.69 (22 December 2026)

- When the page of the app crashes, or can no longer be loaded, a message says so, with a button to reload it. The window stayed empty before.
- An unexpected error no longer shows a technical message in English: the app says it in your language, goes on, and keeps the details in `error.log`, in its data folder.

## 0.12.68 (22 December 2026)

- A saved profile that does not fit the keyboard is refused before anything is written: a lighting zone or a macro that the keyboard does not have, or a key or a zone present twice in the file. They used to be written, or to replace each other without a word.

## 0.12.67 (22 December 2026)

- When you disconnect while the keyboard restarts to change its polling rate, the app no longer connects again by itself, and the welcome page can be used at once.

## 0.12.66 (22 December 2026)

- When the keyboard does not confirm a factory reset, because it was unplugged or gave no answer, the app disconnects and says on the welcome page that the reset may be incomplete. The message stays until the next connection. No answer used to pass for a success.
- After a factory reset, the keyboard is read again at once instead of after three seconds.

## 0.12.65 (22 December 2026)

- When the keyboard is unplugged during a factory reset, the app no longer says that it was reset: it says that the reset may be incomplete, and keeps the polling rate of each profile.

## 0.12.64 (22 December 2026)

- The question asked when you quit with unsaved changes now looks like the rest of the app. The Windows one only appears if the page no longer answers.
- In French, the button that records a macro as you type is now called “Capturer la frappe”: its name was almost the same as the one that saves the macro.

## 0.12.63 (22 December 2026)

- In Advanced and Macros, what is not saved yet is no longer lost without a question: when you choose another function, key, macro, page or profile, or disconnect. Quitting the app asks too.
- When Fn or a game changes the profile, what is not saved is kept: a line at the top says where, and you find it again when you come back to that profile and page. It lasts until the app is closed.
- When the app cannot start, it says so and keeps the details in `startup-error.log`, in its data folder. The window stayed empty before. An error of the page also shows a message, with a button to reload.

## 0.12.62 (22 December 2026)

- Before a factory reset, the app says that the colour correction and the calibration of the keys are erased too, as measured on the real keyboard, and what a backup holds.
- When a profile loaded by hand has another colour correction than the active one, the app asks which one to keep. An older backup changed the white of the keyboard without a word.
- A game still loads its saved profile at once, but the colour correction of the keyboard stays. The question waits in the app until you answer, and the answer is remembered for this profile.

## 0.12.61 (22 December 2026)

- A profile changed with Fn while the app works no longer mixes two profiles, also when the keyboard says nothing of the change. The active profile is read again at the end of a backup, which is refused if it changed, and after each reading of a restore, before anything is written.
- A change of several keys, like the actuation point of a selection, stops as soon as Fn changes the profile: the rest went to the new one. A message says that only a part was written.

## 0.12.60 (22 December 2026)

- The colour correction stops at 100 instead of 255. Above it, at full brightness, the keyboard lost the colour: white turned blue with red at 101. A higher value already in the keyboard stays until its slider is moved.

## 0.12.59 (21 December 2026)

- Files of the official website are no longer imported. Load such a file on the website, which writes it to the keyboard, then save the profile in the app: what the keyboard really kept is read, nothing is guessed. Such a file now gets a message that says so.
- The warnings about the parts of these files that were left out go with them.

## 0.12.58 (21 December 2026)

- Sensitivity no longer offers a release point without Rapid Trigger: the keyboard ignores it and lets go of the key at its actuation point, as checked on the real one. The app showed a value that was never applied. The demonstration follows. The release distance of Rapid Trigger works and stays.

## 0.12.57 (21 December 2026)

- When the keyboard changes profile without announcing it while a profile is written, nothing more goes to the new one: after a write left without an answer, the app reads the active profile before sending anything again. Found on the real keyboard, where three settings had landed in the other profile.

## 0.12.56 (21 December 2026)

- A file of the official website says what it leaves out: the app warns before importing it when keys were also set for the system that was not active, Mac most of the time.
- Such a file is refused in the other mode, since the website mixes the keys of both systems when it reads that part.
- An unknown function, a damaged macro length or an unknown lighting state in such a file is refused with its place, instead of being replaced or cut.
- When Fn changes the profile while the app asks whether to replace it, nothing is written in the new one.

## 0.12.55 (21 December 2026)

- An advanced function that the app does not know is no longer taken for no function. Its key shows “?”, and nothing replaces it: the profile can be neither saved nor replaced until you remove that function yourself on the “Advanced” page. Before, a backup lost it without a word.
- An incomplete answer from the keyboard is refused, instead of being read as zeros.

## 0.12.54 (21 December 2026)

- A command that could not be sent, because of the cable for example, no longer passes for a command that the keyboard does not know: the app sends it once more, then says what failed instead of going on with default values.
- While a profile is written, the app checks that Fn has not changed the profile just before each report is sent, and no longer only when it is decided. The message says whether something was already written.
- A profile is no longer saved when Fn changes the profile during its reading: the file would have mixed two profiles.

## 0.12.53 (21 December 2026)

- A short page is no longer as tall as the longest page seen before it: Calibration, Macros and Profiles kept a scrollbar and an empty area.
- What a closed fold holds is no longer drawn: empty buttons showed below Sensitivity and Advanced, and pieces of the colour correction below Lighting.

## 0.12.52 (21 December 2026)

- A profile change that the keyboard does not announce is also followed when a reading under way sees the new profile first. Found on the real keyboard: 3 changes out of 12 were still missed.

## 0.12.51 (21 December 2026)

- A profile change made with Fn while the app reads the profiles is no longer taken for the number of profiles or for a name: the list could show too few profiles, without an error.
- A profile name is asked again when the keyboard leaves it without an answer, as it does at the moment Fn changes the profile: the list showed "Profile 3" instead of its name.
- When the keyboard sends its gamepad state instead of announcing the profile chosen with Fn, which happens when it is read a lot, the app now checks the active profile and follows the change.

## 0.12.50 (21 December 2026)

- A key that empties below or beside a selected key now shows its own level until the end. After All then ZQSD on Sensitivity, the liquid made a large bump around the four keys, and the keys below them stayed full, then emptied at once. Selected keys that touch now also fill each at its own level before they join.

## 0.12.49 (21 December 2026)

- Every lesson now waits under its title, How it works, and plays only once it is opened: on Advanced, when the chosen key has no advanced function, and among the layer keys of the Key map, it was shown at once. Advanced 28.4 % → 15.7 % of one processor core while the lesson is closed. A lesson opened stays open while the function is set.

## 0.12.48 (21 December 2026)

- The liquid of the tubes in the lessons (advanced functions, layers, sensitivity, macros) moves 60 times per second instead of following the screen, up to 165 times per second: Advanced 38.5 % → 28.4 % of one processor core. On a 60 Hz screen nothing changes.

## 0.12.47 (21 December 2026)

- The live preview no longer draws the keyboard again with React at each reading: the board writes the new colours on its keys and repaints the glow itself. Lighting 18.2 % → 15.2 % of one processor core; Key map is unchanged at about 15 %. The look stays the same.

## 0.12.46 (21 December 2026)

- The live preview draws the keys, the glow and the light on the desk again only when the colours read from the keyboard have changed. With a fixed colour, or between the steps of a slow effect, it then costs only the reading.

## 0.12.45 (21 December 2026)

- The bar at the top has its own canvas too: the liquid under the chosen page, the profile menu, Disconnect, and the logo at rest. As soon as the pointer is over the logo, or it leans, falls or breaks, it is drawn as before. Settings 6.6 % → 4.8 % of one processor core, Key map 18.7 % → 16.4 %, Lighting 20.8 % → 18.5 %. At rest, nothing in the app moves outside its two canvases any more, apart from the demonstration of the advanced functions.

## 0.12.44 (21 December 2026)

- The sliders, the text and number fields and the file buttons are drawn by the canvas behind the page too, and the hidden button inside each closed menu no longer moves for nothing: Lighting 23.3 % → 20.1 % of one processor core, Sensitivity 22.7 % → 18.9 %. At rest, nothing moves in the page any more apart from the demonstration of the advanced functions.

## 0.12.43 (21 December 2026)

- What moves at rest in the page, the panels under it, the grey shapes and the liquid of the buttons, choice groups and checkboxes, is drawn by one WebGL canvas behind the page: Settings 12.5 % → 7.1 % of one processor core, Lighting 29.8 % → 23.3 %, Macros 12.5 % → 7.2 %. The look stays the same. Without WebGL, everything is drawn as before.

## 0.12.42 (21 December 2026)

- The liquid out of sight, scrolled away or below the window, is no longer drawn, and the demonstration of the advanced functions stops when it is out of the screen: Lighting 37.0 % → 32.2 % of one processor core.

## 0.12.41 (20 December 2026)

- At rest, the liquid now moves 15 times per second everywhere, not only behind another window: about half the processor. What moves after a click or under the pointer stays as smooth.

## 0.12.40 (20 December 2026)

- When another window is in use, a game for example, and the app stays in sight on a second screen, its liquid moves 15 times per second instead of 30, for less processor. It goes back to 30 as soon as the app is used again.

## 0.12.38 (20 December 2026)

- A file of the official website without a release point now uses the actuation point for it, as the keyboard does, instead of sending 0 mm.

## 0.12.37 (20 December 2026)

- The files of the official website are read with the encryption built into Electron, instead of the old crypto-js library.
- The installer comes with its SHA-256, and the README explains how to check it.

## 0.12.36 (20 December 2026)

- When the app does not know a setting of an advanced function, the message names the key and says how to repair it. That function can no longer be saved, and lost, without choosing its priority first.
- In a browser, a damaged list of saved profiles has its own message, with the place where its text is kept.

## 0.12.35 (20 December 2026)

- Disconnecting while the app is talking to the keyboard no longer risks freezing the window.

## 0.12.34 (20 December 2026)

- When a file from the official website is incomplete, the message names what is missing.
- A command that could not be sent to the keyboard is sent again, up to three times.
- Unplugging the keyboard while it is being read stops the reading at once, so that plugging it in again right away works.
- A profile with a value the app does not know is refused when saving it, rather than the day it is loaded.

## 0.12.33 (20 December 2026)

- A saved profile that can no longer be read is now reported on the Profiles page, with the place of its file, instead of silently missing from the list. Nothing is deleted.
- Loading a damaged profile, or failing to list the open programs, shows a clear message.

## 0.12.32 (20 December 2026)

- The lighting settings of a saved profile are read until the keyboard gives the same answer twice, so that a lighting change at that moment can no longer put wrong values in it.

## 0.12.31 (20 December 2026)

- Keylixir no longer offers to continue with a keyboard version it was never checked with: it does not connect, writes nothing, and shows the version found.

## 0.12.30 (20 December 2026)

- Keylixir asks before connecting to a keyboard version it was never checked with. Nothing is written to it, not even the polling rate of the profile, until you accept.
- A lighting change made on the keyboard is no longer taken for the answer to another lighting reading.
- A saved profile with an invalid value, or with too many colours or macro actions, is refused before anything is written, instead of being cut to fit.

## 0.12.29 (20 December 2026)

- In French, the bar at the top no longer runs past the edge of a window between 1120 and 1205 pixels wide.

## 0.12.28 (20 December 2026)

- New **Colour theme** choice in Settings, under **Display**: Elixir, Abyss, Absinthe, Amber, Rose and Mercury. It changes the liquid, the highlights and the tint of the backgrounds, at once, and is kept for the next start.

## 0.12.27 (20 December 2026)

- A drop between two thin lines marks the gap in the menu, between the pages about the keyboard and the others.

## 0.12.26 (20 December 2026)

- The icons of the menu line up: all have the same height and are centred above their name.

## 0.12.25 (20 December 2026)

- The Brush button shows a brush, dipped in the chosen colour, instead of a flask.

## 0.12.24 (20 December 2026)

- Between two buttons one above the other, the liquid falls straight down in a short stream, instead of a wide slanted one that ran over both.

## 0.12.23 (20 December 2026)

- The liquid and the guides keep moving while another window is in use, as long as Keylixir is in sight, for example on a second screen. They still rest when it is hidden or covered. They move a little more smoothly, 30 times per second instead of 20.

## 0.12.22 (20 December 2026)

- New **Reduce animations** option in Settings, under **Display**. It is on by itself when the system asks for less movement, and a change of either takes effect at once.

## 0.12.21 (20 December 2026)

- **Live preview** is now in Settings, under **Display**. Turned off, the keyboard keeps its colours on screen without movement, and a reminder above it leads to the setting.

## 0.12.20 (20 December 2026)

- Sensitivity has its animated lesson, under **How it works**: the actuation point, Rapid Trigger compared with a fixed point, and the dead zones. It follows the settings of the selected key.
- Macros has one for the trigger being set, under **How this trigger works**: what another press, or letting go of the key, does to the sequence.

## 0.12.19 (20 December 2026)

- The layers have their animated lesson, on the Key map page: it shows what a key does with and without Fn, and what **None**, **Transparent**, **Fn** and **Layer 0** mean. It is in the **Layers** category, and under **How the layers work** when no key is selected.

## 0.12.18 (20 December 2026)

- On the sides of the keyboard, the LED under the pointer is marked on the line of light itself, whose bends it follows, instead of by a frame.

## 0.12.17 (20 December 2026)

- Under the warning of each advanced function, **Games concerned** opens the list of games and tournaments that forbid it, or allow it, with a link to each rule.

## 0.12.16 (20 December 2026)

- Each advanced function has a short animated lesson: the liquid rises in a tube as the key goes down, and the action that is sent fills up. For opposite keys, choose a priority to see what it changes. While a function is being set up, its lesson follows the settings.

## 0.12.15 (20 December 2026)

- The edges of the selected keys show a little through their liquid.

## 0.12.14 (20 December 2026)

- The selected keys that touch share one liquid, which goes over the space between them.

## 0.12.13 (20 December 2026)

- In the menus, the liquid runs from one choice to the next in a stream, as between the buttons.

## 0.12.12 (20 December 2026)

- On the Profiles page, click a profile of the keyboard to use it: the liquid runs to it. The small pen renames it.

## 0.12.11 (20 December 2026)

- A second click on the eraser no longer goes back to the brush.

## 0.12.10 (20 December 2026)

- The liquid runs between Keys and Decor on the Lighting page, as between the other choices, instead of jumping.

## 0.12.9 (20 December 2026)

- The liquid of the chosen button no longer disappears while it is clicked.

## 0.12.8 (20 December 2026)

- The liquid reaches what did not have it yet. The colours of an effect are small glasses of dye, and the chosen one is full. The effects are grey shapes like the other choices.
- While calibrating or testing, the liquid rises in each key as it goes down.
- Messages are full of liquid, which then runs out. The progress bar has the waves of the sliders.
- Menus, the programs offered for a game, the cross that removes one and the title of the colour correction react under the pointer like the buttons. The scroll bars have the same colours.
- The main button of a confirmation is full. No more lines around messages, confirmations and empty lists.

## 0.12.7 (20 December 2026)

- The first colour of an effect is shown as the rainbow it is on the keyboard, and can no longer be edited.

## 0.12.6 (20 December 2026)

- The selected keys no longer have a black outline.
- The handles of the sliders are white circles.

## 0.12.5 (20 December 2026)

- Softer colours for all the liquid: pale blue and lavender, as under the pointer on a white key.
- The flask and the name of the logo have the waves of the controls, with a second surface behind and a bright edge. The liquid moves when the flask is touched. The icon of the app follows.
- What happens to the flask when it is mistreated uses the same liquid too.

## 0.12.4 (20 December 2026)

- The selected keys fill with the same moving liquid as the other controls, and it rises a little in the key under the pointer.
- A painted key fills with the colour of the brush, which then runs out under it, where the light is. The eraser empties it.

## 0.12.3 (20 December 2026)

- The open page is filled with liquid in the bar, like any other choice: it runs from one page to the next, and a new profile dyes it for a moment.
- Fields are grey shapes with a little liquid at the bottom, which takes its colour and rises while you type. Links have a film of it too.

## 0.12.2 (19 December 2026)

- New logo in the bar: a larger flask and the name in its own letters, drawn like glass tubing. The same moving liquid fills both, and the line under the bar turns into a wave below the open page. The version is now shown on the welcome page and in the settings only.
- The flask of the logo is made of glass. Handle it with care.
- Hold the button and slide to paint several keys, or several LEDs of the Decor, in one go.
- New look for all the controls, without edges. Buttons, menus, sliders, switches and boxes are grey shapes with a wave at the top, which a moving liquid fills. In a group, the liquid of the old choice runs to the new one in a thin stream: one empties while the other fills, from the side the liquid comes in, with waves and splashes. Fields stand on a line that turns into a wave.
- One set of colours, corners and small signs everywhere: check boxes, switches, links, the selected key, the profile in use, messages.
- Every surface has a second, fainter wave behind it. The waves never stop while Keylixir is in front. They rest when another window is in use, such as a game.
- A drop of colour spreads on the key you paint, and a new profile dyes the wave of the bar.
- The keyboard looks like the real one on every page: white, grey and blue keys, white plate, black case. Its light shows between the keys, through the openings of the plate, and the one of the Decor on each side.
- Showing the colours takes less processor, whether Keylixir is in front or behind a game.
- The Decor zone shows the two edges of the keyboard, with each LED where it really is, in the colours of the real keyboard, instead of a row of squares.
- Both sides can be painted at once, or each one separately.

## 0.6.5 (19 December 2026)

- The colours keep following the keyboard while a game is running, also when Keylixir is on a second screen.
- The Lighting page takes about three times less processor while another window is in use: the colours then change without fading.
- The colours are read at a steady pace of 30 times per second on every page, so that they move more smoothly.

## 0.6.0 (19 December 2026)

- The colours of the keyboard now show on every page where it appears. They light the lower edge of the keys and the space around them, so that the text stays readable.
- The Live preview switch applies to all these pages and is kept when the app closes.

## 0.5.1 (19 December 2026)

- Changing profile no longer loses a second: the keyboard ignores the command that follows, and the app now repeats it at once instead of waiting.
- A game is noticed within half a second instead of three, with less work for the PC.

## 0.5.0 (19 December 2026)

- The app is available in English and French. It follows the language of Windows, and can be changed at any time.
- New Profiles page: save as many profiles as you like in the app, then load, update, export or rename them.
- Profile per game: the app detects a game of your list, loads its profile, and brings the default one back when it closes. It can keep running next to the clock and start with Windows.
- Loading a profile only writes what differs, and stops if the profile is changed on the keyboard meanwhile.
- Wording, spacing and keyboard access reviewed on every page. The bar fits in the smallest window.
- Light bulb icon for Lighting, and a vial of dye that shows the brush colour.
- Code comments and documentation in English; code checks and end-to-end tests of the whole app.

## 0.4.0 (19 December 2026)

- The app is now called Keylixir (formerly Keyz Manager). Windows sees it as a new app: uninstall the old one. Backups stay readable.
- New identity around chemistry: logo, page icons, a welcome flask that fills while the keyboard is read, one reagent per profile, one test tube per macro and graduated sliders.

## 0.3.1 (19 December 2026)

- Removes the flicker when changing profile: the page stays in place and only the values change.
- Prevents a setting of the old profile from being written into the new one while it is read.

## 0.3.0 (19 December 2026)

- Redesigns the sliders and switches.
- Animates the interface: keys that sink, a halo of the colours around the keyboard, a welcome screen that lights up while reading, transitions between pages. Follows the Windows setting that reduces animations.
- Documentation, automatic test of the interface and checks on GitHub.

## 0.2.8 (19 December 2026)

- Removes the Xbox gamepad mode and the compatibility mode, which have no Windows driver.
- Allows leaving Xbox mode if the keyboard is already in it.

## 0.2.7 (19 December 2026)

- Adds a polling rate per profile.
- Retries the connection when the keyboard has just restarted.
- Names Alt + Tab, Page back and Search.

## 0.2.5 (19 December 2026)

- Reconnects by itself when the gamepad mode changes.
- Moves the Disconnect button to the top bar.

## 0.2.2 (19 December 2026)

- Reorganises the interface: bar at the top, lighting first, the same keyboard for every key setting.

## 0.1.8 (19 December 2026)

- Names effects 6 to 11 of the decor.

## 0.1.7 (19 December 2026)

- Adds the live preview of effects.

## 0.1.4 (19 December 2026)

- Corrects the description of the toggle (TGL) and removes its duration.

## 0.1.3 (19 December 2026)

- Imports files from the official website.
- Fixes the import, which could overwrite Windows keys.
- Waits for the keyboard to save before changing profile.

## 0.1.0 (19 December 2026)

- First version.
