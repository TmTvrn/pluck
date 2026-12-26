# Pluck on the desktop

The game in a window of its own, for Windows, Linux, the Steam Deck and Mac. It never goes to the net. This folder has its own `package.json`; nothing here is needed for the page.

```
npm ci                 # once, in the folder above: the game itself
cd desktop
npm install            # once: Electron and the packer
npm start              # builds the game and opens it
npm run check          # opens it, looks whether it plays, saves and fills the screen, says so and closes
```

On a Linux machine without a screen: `xvfb-run -a npm run check`. As root, Electron also wants `--no-sandbox`.

## Building

| For | Command | Result | Best built on |
|---|---|---|---|
| Windows | `npm run win` | `release/win-unpacked` with `pluck.exe` | Windows or Linux |
| Linux and Steam Deck | `npm run linux` | `release/linux-unpacked` with `pluck` | Linux |
| Mac | `npm run mac` | `release/mac-universal/Pluck.app` | a Mac. It has to be signed and notarised with your own Apple account |

These are plain folders on purpose: Steam brings its own installer and updates. Upload each folder as a depot of its own and set the program above as its launch option. The Deck can also run the Windows build, but the Linux one starts faster and needs no Proton.

`npm run icon` draws `icon.png` again out of the real game (it needs Playwright in the folder above). The packer makes the icons of each system from it.

## What it does

- **Full screen** from the start, `F11` or `Alt+Enter` for a window, and back. It remembers which, and where the window stood. Settings has it too, and the title has Quit.
- **Saves** are in the page as always, and also in `saves.json`, written beside the old one and then swapped, with the one before kept as a spare. If a later file comes from another machine, that one counts.
- **Gamepads** work like in the browser. In Steam, choose the plain Gamepad template. On the Deck it knows where it is and names the buttons as they are written there.
- No menu bar, no way out to a website, one copy at a time, and the screen does not fall asleep while you play with a gamepad.

## Steam Cloud

Auto-Cloud, one file, `saves.json`:

| System | Root | Folder |
|---|---|---|
| Windows | `WinAppDataRoaming` | `Pluck` |
| Linux, Deck | `LinuxXdgConfigHome` | `Pluck` |
| Mac | `MacAppSupport` | `Pluck` |

Not in here yet: achievements (the game keeps its own, the marbles in `src/journey/deeds.ts`, whose names Steam can take over) and anything else that needs Steam's own library.
