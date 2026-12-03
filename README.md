# PassManager

A zero-knowledge password manager for Windows and the web. Vault items are encrypted on the
device with AES-256-GCM (key derived from the master password with PBKDF2-SHA256, 100k iterations)
before being synced to Firebase Firestore. Only ciphertext leaves the device.

## Features

- 3-pane vault: sidebar (views & categories) · searchable item list · item details
- Password health: weak, reused and >1-year-old passwords
- Password generator (unbiased CSPRNG, guarantees each selected character type)
- Favorites, categories, sorting, keyboard shortcuts
- Lock screen + auto-lock after inactivity; desktop app also locks when Windows locks or sleeps
- Copied passwords are cleared from the clipboard automatically (desktop: always; web: when permitted)
- Import CSV from Chrome / Edge / Firefox / Bitwarden / 1Password / LastPass; encrypted JSON backup & restore
- Recovery key for forgotten master passwords; light / dark / system theme

### Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl+K` / `Ctrl+F` | Search |
| `Ctrl+N` | New item |
| `Ctrl+G` | Password generator |
| `Ctrl+L` | Lock vault |
| `Ctrl+,` | Settings |
| `↑` / `↓` | Move through the list |
| `Esc` | Close dialog |

## Setup

Requirements: Node.js 20+ and a `.env` file with the Firebase web config. Copy
[`.env.example`](.env.example) to `.env` and fill in the values.

```
npm install
```

## Run

| Command | What it does |
| --- | --- |
| `npm run dev` | Web app at http://localhost:5173 |
| `npm run electron:dev` | Desktop app with hot reload |
| `npm run electron:start` | Build, then run the desktop app from `dist/` |
| `npm run build` | Production web build in `dist/` (deploy to any static host) |
| `npm run dist:win` | Windows installer + portable `.exe` in `release/` |
| `npm run release:win` | Build and publish a GitHub Release so installed apps auto-update (needs `GH_TOKEN`) |

`npm run dist:win` produces:

- `release/PassManager-Setup-<version>.exe`: installer (per-user, choose folder, desktop + Start menu shortcuts)
- `release/PassManager-<version>-Portable.exe`: single file, no install

The executables are **not code-signed**, so Windows SmartScreen shows "Windows protected your PC"
on first run (click *More info → Run anyway*). Configure a code-signing certificate in
electron-builder before distributing widely.

## Releasing an update

Installed copies (from the Setup exe) check GitHub Releases 10 seconds after launch and every
6 hours, download a newer version in the background and show **Restart now**. If the user picks
*Later*, the update installs when the app closes. Settings → About has **Check for updates**.
The portable exe does not auto-update.

1. Bump `version` in `package.json` (e.g. `1.0.0` → `1.1.0`). Updates are only offered for a higher version.
2. Create a GitHub token with **Contents: read & write** on this repo and set it for the session:
   `$env:GH_TOKEN = "<token>"` (PowerShell). Don't commit it.
3. Commit and push, then run `npm run release:win` ([scripts/release.mjs](scripts/release.mjs)). It
   creates a draft release tagged `v<version>`, builds and uploads the installer, the portable exe,
   `latest.yml` and the blockmap, checks all four arrived, and only then publishes the release.
   If an upload fails the release stays a draft. Run the command again to finish it.

Installed apps download releases without a token, so **the releases must be publicly
downloadable**: either make this repository public, or point `build.publish` in `package.json`
at a separate public repo used only for releases.

## Project layout

```
electron/          Desktop shell (main process + sandboxed preload)
src/contexts/      Auth (in-memory key, lock/unlock), Vault (encrypted CRUD), Settings, Toasts
src/lib/           passwords.js (strength, generator, health), csv.js, platform.js (desktop bridge)
src/services/      crypto.js (AES-GCM / PBKDF2 / recovery key), firebase.js
src/pages/         Home (web only), Login, Register, Unlock, Recover, Dashboard (vault)
src/components/    common UI, vault panes, settings
build/icon.png     App icon used for the Windows build
```

## Security notes

- The encryption key exists only in memory. Reloading, closing, locking or auto-lock discards it.
- Desktop renderer: `sandbox`, `contextIsolation`, no Node.js, strict CSP, external links open in the
  default browser, all permission requests denied except clipboard writes, single instance.
- Firestore security rules must restrict `users/{uid}` to its owner. They live in the Firebase
  console, not in this repository. Review them before production use.
- The master password is also the Firebase Auth password, so Firebase Auth processes it at sign-in.
  Moving to a separate auth secret (e.g. a derived login hash) would make the design strictly
  zero-knowledge but requires migrating existing accounts.
