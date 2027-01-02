# User guide

**English** · [Français](GUIDE.fr.md)

## Before you start

Open **Profiles** and click **Save all the profiles**: the four profiles of the keyboard are copied into the app. One that is already there as it is is not copied twice. **Save the active profile** only takes the active one. **Export to a file**, in the **⋯** menu of a saved profile, makes a copy you can store elsewhere. A saved profile only holds the active system (Windows or Mac).

Each change is written to the keyboard at once, except in **Advanced** and **Macros**, where you have to save. The app asks before losing what is not saved. If the profile changes meanwhile, with Fn, a game or the icon next to the clock, your changes wait for you on their page of their profile, until you quit the app. Wait two seconds after the last change before unplugging.

The language is that of Windows. You can change it on the welcome screen or in **Settings**.

## Pages

### Lighting

Choose an effect, then its brightness, speed and colour. The first colour is a rainbow and cannot be edited. To paint keys, choose the **Brush colour** and turn on **Paint**: the left button of the mouse then paints, and the right one erases. Hold it and slide for several keys at once. With the keyboard, Enter paints the key that has the focus and Delete erases it. **Paint** is off when the page opens and after a change of profile: clicking the keyboard then changes nothing. The **Painted keys** effect only lights painted keys. In the **Decor** zone, its equivalent is **Painted LEDs**.

The keyboard only has **one painting for its four profiles**: what you paint or erase in one of them shows in all of them. The effect, its brightness, its speed and its colours belong to each profile.

**Undo** and **Redo** (Ctrl+Z and Ctrl+Y) go back over your last changes to the lighting. A whole stroke is one step, and so is **Clear all**. A change made in the other zone brings it back on screen. Nothing is written if the lighting was changed in another way since, with Fn for example.

The **Decor** zone shows the two edges of the keyboard, with 15 LEDs on each side. **Paint both sides** gives the same colour to the two LEDs that face each other; turn it off to paint one side only. The effect, brightness and speed always apply to both sides.

The keyboard is drawn in its real colours on every page, with its light between the keys and the one of the Decor on each side. Turn off **Settings → Display → Live preview** to show them without movement; they are then read again only when the lighting changes. Otherwise they keep moving during a game as long as the window is in sight. The app reads them 30 times per second, and 10 times while they do not change, for less processor.

**Settings → Display → Colour theme** changes the liquid and the backgrounds of the app, with twelve themes to choose from. It does not touch the lighting of the keyboard.

**Settings → Display → Reduce animations** stops the movement of the liquid and of the guides. It is on by itself when Windows is set to show no animation effects.

At rest, the liquid moves 15 times per second, for little processor: it stays alive on a second screen during a game. Minimised, the app stops its animations.

### Key map

![Key map page](images/key-map.png)

**Undo** and **Redo**, above the keyboard here and in Sensitivity, go back over your last changes (Ctrl+Z and Ctrl+Y). Lighting has its own list. Both are emptied when you change profile or close the app.

Select a key, then the action to give it. The **Fn**, **Fn2** and **Fn3** layers apply while the matching key is held. Open **How the layers work**, or the **Layers** category of a key, for a short animation. The meaning of each choice is shown there too.

- To change profile from the keyboard, put **Control → Profile 1 to 4** on the Fn layer. There is no factory shortcut.
- "No known effect" marks a factory code whose effect was not found.
- From the factory, a long press on **Fn + Esc** resets the keyboard: profiles, colour correction and calibration of the keys. Avoid this combination if you have no backup.

### Sensitivity

![Sensitivity page](images/sensitivity.png)

Select one or more keys: click them, or hold the button and slide over several. A slide that starts on a selected key removes instead. When they do not have the same value, the page says **Mixed** and between which ones; the value you then give goes to all of them. With **Rapid Trigger**, a key resets as soon as it moves up, without waiting for a fixed point. A very low value can cause unwanted presses. A **preset** sets all the selected keys at once: choose a ready-made one, or save the values of the selected keys under a name in **My presets**. They stay on this PC. Open **How it works** to see each setting in action, with the values of the selected key.

### Advanced

![Advanced page](images/advanced.png)

| Name | Initials | Effect |
|---|---|---|
| Opposite keys | SOCD | Chooses which key wins when both are held |
| Deepest key | RS | Only the one pressed deepest is active |
| By depth | DKS | Up to four actions on press and release |
| Three depths | MPT | Three actions at three depths |
| Tap or hold | MT | One action for a tap, another for a hold |
| Toggle | TGL | One press locks the key, the next one releases it |
| Press and release | END | One action on press, another on release |

A short animation shows how each function works. While you set one up, open **How it works** to see it again with your settings.

Some games and tournaments forbid these functions. Open **Games concerned** to see which ones, with a link to each rule. The list is not complete, and rules change: check the ones of your game.

### Calibration

Start, press each key all the way down once, then click **Finish** when they all show "Done". The keyboard types nothing meanwhile. **Test the travel** shows the measured depth without changing anything. During this test, the app ignores the keys you press: click **Finish** to end it.

### Macros

![Macros page](images/macros.png)

The keyboard has four macros, which share 112 actions: pressing a key is one action, releasing it is another. Record a sequence of keys, choose how it repeats and save it. **How this trigger works** shows what the chosen trigger does. Then put it on a key from **Key map → Macros**.

### Profiles

![Profiles page](images/profiles.png)

- **On the keyboard**: the four profiles stored in the keyboard.
- **In the app**: your collection, on this PC. **Load** copies a profile into the active one. Its **⋯** menu renames it, replaces it with the active one, exports it or deletes it.
- When the profile you load has another **colour correction**, the app asks which one to keep. The one of the keyboard is usually the right one: it decides whether white looks white.
- When it was saved with other **painted keys**, the app asks too: using them changes the four profiles of the keyboard.
- The other actions are in the **⋯** menu of each part. **Export everything** makes one file with all the saved profiles and the list of games, to move to another PC. There, **Add a file** reads it: nothing is replaced, and what is already there is skipped.
- **Add a file** and **Import into the active profile** accept backups from the app. A `keyboard_config.json` file from the official website must be loaded on the website, which writes it to the keyboard: then save the profile in the app.
- A backup in which something is missing (a key, a lighting zone or a macro) is refused, also for a game: nothing is written to the keyboard.

### Games

1. Start the game, open **Profiles**, then click **Add a game** and choose it. **Find the .exe file** also works when it is closed.
2. Choose its profile: one of the keyboard, or one saved in the app.
3. Choose the **default profile**, which comes back when the game closes.

The keyboard only has four profiles, so a saved profile borrows the place of one of them during the game. The app chooses it, never the default one, and puts back what it held when the game closes. Copying takes about a second, whereas a profile already on the keyboard is active almost at once.

What you change during a game is saved in its profile. If you load another profile by hand meanwhile, it only stays until the game closes.

What is painted is the exception, since the four profiles share it: a game leaves it as it is, and what you paint during a game stays afterwards. The painted keys of a saved profile are only used when you load it by hand.

If the app was cut short during a game, it puts everything back the next time. If that place was changed in between, on another computer for example, the app writes nothing and shows a line at the top of the page: **Choose** what to keep. The same goes for a keyboard reset with **Fn + Esc** during a game: the saved profile of the game stays as it was.

The app has to be running, in a window or [next to the clock](#while-the-app-is-out-of-sight).

When the saved profile of a game has another colour correction, the game starts with the one of the keyboard. The app then shows a line at the top of the page: **Choose** answers once for all for this profile.

If several games are open, the keyboard takes the profile of the one you are playing, after half a second to a second in front. The desktop and the other programs change nothing: the profile of the last game used stays until another one takes over, or until it closes. A profile you choose by hand stays just as long.

The app only reads the names of running programs and which window is in front, as the Task Manager does. It does not touch the game. Some launchers start a second program: if nothing happens, add the one that stays open during the game.

### While the app is out of sight

At the bottom of **Profiles → Games**, **Keep running when the window is closed** leaves the app next to the clock. **Start with Windows** then opens it without a window. Neither needs a game in the list.

**The icon next to the clock.** Click it to open the window. Right-click it to choose one of the four profiles of the keyboard, or to quit. The profiles are greyed out while the keyboard is being read or changed, and during a calibration. The profiles saved in the app are not in this menu.

**What the app tells you.** Only while it is minimised or next to the clock:

| When | Card in the corner of the main screen | Windows notification |
|---|---|---|
| The profile has just changed, with Fn, a game or the icon | Its name, for 2 seconds | No |
| A game or the icon could not change the profile | "Profile not loaded", for 5 seconds | Yes. Click it to open the app and see why |
| The change waits for you to release the keys | "Release the keys", after a second and a half, until you do | No |

The card takes neither the focus nor the clicks, and makes no sound. **Settings → Display → Show the profile when it changes** turns it off. The Windows notification is set in the settings of Windows.

**Their limits:**

- **A game in exclusive full screen hides the card.** Such a game has the whole screen to itself, and no ordinary window can be shown over it. Drawing inside the game would need to put code into it, which anti-cheat software may punish: Keylixir never does. If the game offers it, choose "borderless" or "windowed full screen" to see the card.
- **Windows may hold its notifications back during a game**, or when "Do not disturb" is on. They then wait in the notification centre.
- **A window behind the game is not out of sight.** The app does not know that another window covers it: minimise it to see the card.
- **The card is only shown on the main screen** of Windows.
- **Nothing is shown when the app is closed.** The keyboard still changes profile with Fn, but nobody tells you.
- **Plugging the keyboard in or out shows nothing**, nor does the profile found when it connects.

### Settings

![Settings page](images/settings.png)

- **Polling rate**: the keyboard has a single one for all its profiles, and restarts when it changes: it cuts out for a few seconds.
- **Gamepad mode**: Windows sees the keyboard as a gamepad. Then assign buttons from **Key map → Gamepad**. A game that only accepts Xbox gamepads may not recognise it.
- **Turn the lighting off after**: how many minutes the keyboard waits before it turns its lighting off, or never.
- **Phantom press protection**: avoids keys that trigger on their own with very sensitive settings.
- **Tell me about new versions**: the app looks for a new version once a day at most, 30 seconds after it opens at the earliest. It tells you of each one once, never during a game, and installs nothing: **See what is new** opens its page in the browser. For this, it asks GitHub, which sees your IP address and the time. Nothing is sent about you, your keyboard or the version you have. Turned off, the app contacts no site by itself; **Check now** still asks once.
- **Restore factory settings**: erases every profile on the keyboard, with no way back. **Save all, then erase** first copies the four profiles into the app, and erases nothing if one of them cannot be saved. Profiles saved in the app remain.

## Solving a problem

| Problem | Solution |
|---|---|
| "Keyboard not found" | Check its USB cable, close the official website, then plug it in again |
| "The keyboard did not answer" | Close any other software that sets the keyboard up, plug it in again, then reconnect |
| "This keyboard version is not supported yet" | Keylixir was never checked with this firmware and wrote nothing. The keyboard keeps its settings and works as before. Look for a newer version of the app with **See all the versions**, or report the version shown |
| The keyboard cuts out for a few seconds | This is normal after a change of polling rate or gamepad mode |
| A game does not change the profile | Check that "Running" appears next to it in **Profiles**. If not, add the program that is open during the game |
| The card with the profile does not appear | It is only shown while the app is minimised or next to the clock, and never over a game in exclusive full screen: see [its limits](#while-the-app-is-out-of-sight) |
| The profile does not change | Release all the keys: the app waits for it, so that none stays stuck |
| Mac mode is refused | The keyboard goes back to Windows mode by itself: this is how firmware 0.0.2.0 behaves |
| The keyboard is in Xbox mode | Windows has no driver for it: choose "On" or "Off" in **Settings → Gamepad mode** |
| The keyboard types nothing | The app may have been cut short during a calibration: connect the keyboard in the app again, or unplug it and plug it in again. The app then says what happened |
| A key triggers by itself | Raise its actuation point, turn on phantom press protection, then calibrate again |

To report a problem, [open an issue](https://github.com/zeno011/keylixir/issues/new/choose) with the app version and the firmware (**Settings → Information**) and the message shown. Issues are public: first remove what concerns you from the texts and the pictures, such as the name of your Windows account in a path.
