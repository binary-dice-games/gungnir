# gungnir

gungnir turns your phone or tablet into a precise air mouse, a touch screen or a
pressure-sensitive pen for drawing on your computer's screen. A server runs on the computer (Windows, Linux or macOS); the
phone connects to it from the browser, with nothing to install.

> **Status:** complete, but tried only by automated tests on
> Linux; macOS and iPhones are untested. The way over the internet starts working once the phone
> page is published ([docs/publishing.md](docs/publishing.md)).

- **Wrist and arm for the overall position:** the phone's gyroscope moves the
  cursor, like the air mouse of an LG TV remote. With it moves the *area*, a
  rectangle of the computer's screen that is streamed to the phone. The movement
  is smoothed so hand tremor does not shake it.
- **Right thumb for the precise movements:** touching the video holds the area
  still and moves the cursor inside it. A setting keeps the gyroscope aiming meanwhile.
- **Left thumb for the buttons and the zoom:** left and right click, and a slider
  that trades a larger area for more precision.
- **Or touch and pen:** a switch makes the fingers and the pen on the phone or tablet those
  of the computer, with pressure and tilt, also when the computer has neither.
- **Nothing to type:** the server shows a QR code; scan it with the phone's camera
  and click **Allow** on the computer.
- **The area is outlined** on the computer's screen.
- **With or without internet:** with it, the phone opens a public page; without it, the computer
  provides the page over the local network. Mouse and video always go directly between the two.
- **Works with any program:** gungnir moves the computer's own cursor. It is
  meant for remote brainstorming with
  [inksplat](https://github.com/binary-dice-games/inksplat) or other tools.

## Quick Build

```sh
cmake -S . -B build                  # installs npm dependencies on first run
cmake --build build --target check   # lint, typecheck, format check
ctest --test-dir build -C Debug --output-on-failure --parallel
```

Needs Node.js 22.12+ and CMake 3.21+. See [docs/building.md](docs/building.md).

## Run

```sh
npm install
npm start
```

See [docs/using-gungnir.md](docs/using-gungnir.md) for the phone's controls, settings and problems.

## Project Layout

| Path | Contents |
|------|----------|
| `server-app/` | The Electron app on the computer |
| `phone/` | The phone's page |
| `packages/motion/` | Aim filter, gestures, contacts, cursor and area; pure functions |
| `packages/protocol/` | Messages, settings and the link |
| `packages/collab-session/` | WebRTC session, copied from inksplat |
| `scripts/` | Build of the public site |
| `tests/` | Tests, registered with ctest |
| `cmake/` | CMake modules |
| `docs/` | Documentation |
| `spikes/` | Throwaway experiments, outside the checks |
| `spec/` | Design and plan documents, one folder per project |

## Further Documentation

| File | Contents |
|------|----------|
| [docs/building.md](docs/building.md) | Prerequisites, build, check and test |
| [docs/using-gungnir.md](docs/using-gungnir.md) | Connecting, controls, settings, problems |
| [docs/publishing.md](docs/publishing.md) | The public page, installers, signing and releases |
| [docs/manual-testing.md](docs/manual-testing.md) | Checks by hand on real devices |
| [spec/01_core_features/DESIGN.md](spec/01_core_features/DESIGN.md) | How gungnir is meant to work |
| [spec/01_core_features/PLAN.md](spec/01_core_features/PLAN.md) | Implementation steps and their state |
| [spec/INDEX.md](spec/INDEX.md) | Index of the project specifications |
| [CHANGELOG.md](CHANGELOG.md) | User-facing changes |
| [CLAUDE.md](CLAUDE.md) | Coding style and project rules for agents and contributors |

## License

MIT License © 2026 Binary Dice Games. See [LICENSE](LICENSE).
