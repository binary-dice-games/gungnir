# Building

## Prerequisites

- Node.js 22.12 or newer, with npm
- CMake 3.21 or newer (the entry point; no C or C++ compiler is needed)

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

`.github/workflows/ci.yml` runs these steps on Linux, macOS and Windows.
