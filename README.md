# gungnir

gungnir turns your phone into a precise air mouse for drawing on your
computer's screen. A server runs on the computer (Windows, Linux or macOS); the
phone connects to it from the browser, with nothing to install.

> **Status:** not implemented yet. There is a prototype to try the feel of it
> ([spikes/feel](spikes/feel/README.md)); the text below describes what gungnir is
> meant to do.

- **Wrist and arm for the overall position:** the phone's gyroscope moves the
  cursor, like the air mouse of an LG TV remote. With it moves the *area*, a
  rectangle of the computer's screen that is streamed to the phone. The movement
  is smoothed so hand tremor does not shake it.
- **Right thumb for the precise movements:** touching the video holds the area
  still and moves the cursor inside it.
- **Left thumb for the buttons and the zoom:** left and right click, and a slider
  that trades a larger area for more precision.
- **Nothing to type:** the server shows a QR code; scan it with the phone's camera
  and click **Allow** on the computer.
- **Works offline too:** with internet, the phone opens a public page; without it,
  the server provides the page over the local network.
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

## Project Layout

| Path | Contents |
|------|----------|
| `tests/` | Tests, registered with ctest |
| `cmake/` | CMake modules |
| `docs/` | Documentation |
| `spikes/` | Throwaway experiments, outside the checks |
| `spec/` | Design and plan documents, one folder per project |

## Further Documentation

| File | Contents |
|------|----------|
| [docs/building.md](docs/building.md) | Prerequisites, build, check and test |
| [spec/01_core_features/DESIGN.md](spec/01_core_features/DESIGN.md) | How gungnir is meant to work |
| [spec/01_core_features/PLAN.md](spec/01_core_features/PLAN.md) | Implementation steps and their state |
| [spec/INDEX.md](spec/INDEX.md) | Index of the project specifications |
| [CHANGELOG.md](CHANGELOG.md) | User-facing changes |
| [CLAUDE.md](CLAUDE.md) | Coding style and project rules for agents and contributors |

## License

MIT License © 2026 Binary Dice Games. See [LICENSE](LICENSE).
