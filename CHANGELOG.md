# Changelog

All notable user-facing changes to gungnir are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Server app for Windows, Linux (X11) and macOS, and the phone page it serves: connect with a QR
  code over the local network, without internet.
- Mouse mode: the phone's gyroscope moves the cursor inside the area; tap to click, slide to drag or
  draw, tap with a second finger for a right click; zoom.
- **Move the area** in both modes: while held, turning the phone moves the area, also during a drag.
- Touch and pen mode: fingers and pen on the phone or tablet are those of the computer, with pressure
  and tilt, chosen with a switch on the phone.
- A layout for tablets.
- Outline of the captured area on the computer's screen.
- Settings, among them aiming while touching, direct touch and a left-handed layout.
- Pause (Ctrl+Alt+G) and Stop.
- Connecting over the internet without a certificate warning, with a change to the local network
  when that does not work.
- Installers for Windows, macOS and Linux.
