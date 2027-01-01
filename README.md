# Keylixir

**English** · [Français](README.fr.md)

Windows desktop app to set up the **KEYZ ELITE 400 HE** keyboard, without a browser. In English and French.

> Independent project, not affiliated with, approved or supported by The G-Lab. "KEYZ" and "The G-Lab" belong to their owners.

![Lighting page, on the simulated keyboard](docs/images/lighting.png)

## What it does

- **Lighting**: effects, colours, key by key painting, live preview, undo and redo
- **Key map**: the action of each key, on four layers, with undo and redo
- **Sensitivity**: actuation point, Rapid Trigger, dead zones, for several keys at once, with presets
- **Advanced**: SOCD, RS, DKS, MPT, MT, TGL, END
- **Calibration**, and a key travel test
- **Macros**: recording and editing, the four of the keyboard
- **Profiles**: the four of the keyboard, plus as many as you like saved in the app
- **Games**: takes the profile of the game you are playing, and goes back to the default one when the last one closes
- **Next to the clock**: change profile from its icon, and see the active one in the corner of the screen when it changes ([with some limits](docs/GUIDE.md#while-the-app-is-out-of-sight))
- **Settings**: polling rate, gamepad mode, colour theme, language

Settings are stored **in the keyboard**: they still work when the app is closed. Only what belongs to the app stays on the PC: saved profiles, games, presets, theme and language. Switching with games needs the app to be running.

No account, and no internet connection needed. The app only uses one to look for a new version: it asks GitHub, once a day at most. GitHub then sees your IP address and the time, like any website. Nothing is sent about you, your keyboard or the version you have. You can turn this off in **Settings → Information**.

![Profiles page, with a game running](docs/images/profiles.png)

## Install

1. Download `Keylixir-Setup-x.y.z.exe` from the [latest release](https://github.com/zeno011/keylixir/releases/latest) and run it. Windows may show a warning: see [The installer is not signed](#the-installer-is-not-signed).
2. Plug the keyboard in with its USB cable and close the official website.
3. Click **Connect the keyboard**. "Try without a keyboard" opens a demo.

Before your first changes, open **Profiles** and click **Save all the profiles**.

### The installer is not signed

Signing needs a certificate tied to a verified identity, which this project does not have yet. Windows therefore cannot name the publisher, and may show a warning. It does not mean that something was found in the file, nor that the file is safe.

To check that your file is the one that was published, compare its SHA-256 with the one in `SHA256SUMS.txt`, published with it. In PowerShell:

```powershell
Get-FileHash ".\Keylixir-Setup-x.y.z.exe"
```

If they differ, do not run the file. This detects a damaged or replaced file, but unlike a signature it does not prove who made it. GitHub also records which commit and which workflow made each installer. With the [GitHub CLI](https://cli.github.com):

```powershell
gh attestation verify ".\Keylixir-Setup-x.y.z.exe" --repo zeno011/keylixir
```

You can also build the installer yourself with `npm run dist`.

## Compatibility

Only checked on a KEYZ ELITE 400 HE BW (USB `1CA6:3925`, firmware 0.0.2.0), on Windows 11. Other keyboards are not supported. With another firmware, the app refuses to connect, to protect your profiles. It does not update the firmware.

## Documentation

| Document | For |
|---|---|
| [User guide](docs/GUIDE.md) | Using the app, solving a problem |
| [Contributing](CONTRIBUTING.md) | Setting the project up, testing, translating, releasing |
| [Architecture](docs/ARCHITECTURE.md) | Understanding how the code is organised |
| [Protocol](docs/PROTOCOL.md) | Understanding what the keyboard and the app exchange |
| [Changelog](CHANGELOG.md) | Following the changes |

## Development

Node.js 24 or later is required.

```
npm install
npm start
```

## License

Copyright (C) 2026 zeno011

Keylixir is free software: you can redistribute it and/or modify it under the terms of the [GNU General Public License](LICENSE) as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version. It is distributed without any warranty.

The name and the logo of Keylixir are not covered by it: a modified version must use its own. The names and trademarks of the keyboard are not covered by it either.

**Using a part of Keylixir, or inspired by it?** Whether it is the code, the description of the protocol or an idea, a mention of [Keylixir](https://github.com/zeno011/keylixir) with a link would be much appreciated. This is a friendly request, not a condition added to the license.
