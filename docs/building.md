# Building

## Prerequisites

- Node.js 22.12 or newer, with npm
- CMake 3.21 or newer (the entry point; no C or C++ compiler is needed)
- For the browser tests: Chrome (`GUNGNIR_CHROME` is its path if it is not in the standard
  place), and on Linux `xvfb`, `libxtst6` and the libraries Electron needs

## Configure

```sh
cmake -S . -B build
```

The first configure installs the npm dependencies. It installs them again when
`package-lock.json` is newer than what is installed.

## Check and test

```sh
cmake --build build --target check   # lint, typecheck, format check
ctest --test-dir build -C Debug --output-on-failure --parallel
```

While developing, the npm scripts do the same: `npm run check`, `npm test`
(unit) and `npm run test:e2e`. `npx prettier --write .` fixes the formatting.

The browser tests start the real app with a driver that moves nothing. On Linux it runs on a
private X server; on Windows only when `CI` is set, since it captures the screen; on macOS they
are skipped.

`real_touch` tests the system's own touch and pen input and is skipped unless `GUNGNIR_REAL_INPUT` is
set. CI sets it. On your computer it covers the screen and draws on it.

## Run

`npm start` builds the app into `server-app/dist/` and starts it.

`npm run package -w server-app` makes this system's installers in `server-app/release/`, and
`node scripts/build-site.mjs` the public site in `site/` ([publishing.md](publishing.md)).

`.github/workflows/ci.yml` runs these steps on Linux, macOS and Windows.
