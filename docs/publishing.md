# Publishing

## The public page

With internet, the QR code opens `https://binary-dice-games.github.io/gungnir/v1/`
(`packages/protocol/src/online.json`). `.github/workflows/pages.yml` publishes it from `main`.

Once, in the repository's settings on GitHub: **Pages**, **Build and deployment**, **Source: GitHub
Actions**. Then push to `main`, or run the `pages` workflow by hand. Until the page exists, the app
uses the way without internet by itself.

`v1` is the version of the protocol. Before raising it, build the site of the old version and copy
its `v<N>/` folder to `site-archive/v<N>/`, so that installed apps keep a page that understands them.

## Installers

`npm run package -w server-app` makes them for the current system in `server-app/release/`:

| System | Installer |
|---|---|
| Windows | `gungnir-Setup.exe` (x64; Windows on Arm runs it too) |
| macOS | `gungnir-arm64.dmg`, `gungnir-x64.dmg` |
| Linux | `gungnir.deb`, `gungnir.AppImage` |

On macOS the installer for the other processor needs its `koffi` binary first; the release
workflow shows how.

## Release

1. Set the version in `server-app/package.json` and date the section in `CHANGELOG.md`.
2. Go through [manual-testing.md](manual-testing.md).
3. Push a tag `v<version>`. `.github/workflows/release.yml` checks, packages and attaches the
   installers to a **draft** release.
4. Look at the draft and publish it.

The workflow signs when these secrets exist in the `release` environment; otherwise Windows and
macOS warn people who open the installers.

| Secret | What it is |
|---|---|
| `MAC_CSC_LINK`, `MAC_CSC_KEY_PASSWORD` | Developer ID Application certificate (`.p12`, base64) and its password |
| `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID` | For notarization |
| `WIN_CSC_LINK`, `WIN_CSC_KEY_PASSWORD` | Windows code signing certificate (`.pfx`, base64) and its password |
