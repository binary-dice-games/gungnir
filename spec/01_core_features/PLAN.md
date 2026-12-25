# 01_core_features - plan

Design: `spec/01_core_features/DESIGN.md` ("DESIGN" below). Follow the steps in order (step 9 was done with step 7); update this
plan before diverging from it and record each step's result when done.

Steps 1 and 10 need a person with a real computer and phone. "By hand" marks those checks; the
rest runs in CI.

## 1. Prototype

**Goal:** answer DESIGN section 10 before product code. Throwaway: nothing is imported from it
later.
**Deliverables:** `spikes/feel/`, excluded from lint and typecheck, started with one command:

- an Electron app that shows a QR code (offline way: a local HTTPS server with a self-signed
  certificate), captures one display, crops it to the area and moves the cursor through `koffi`,
  on the tester's system first;
- the phone page with the layout of DESIGN 4.1, aim, clutch, press rewind, zoom, and touchpad and
  direct touch;
- sliders on the computer for every *(tune)* value, and a readout of path, round trip time and
  frame rate;
- `spikes/feel/README.md`: how to run it, and a checklist of what to try.

A plain copy of the connection code is enough. No **Allow** question: the README says to run it
on a trusted network only.
**Tests:** none automated beyond starting it under Xvfb once with a Chrome page as the phone. By
hand: the checklist, on one iPhone and one Android phone if possible.
**Result:** built for Windows and Linux X11 (no macOS); waiting for the checklist by hand on Windows
with an Android phone. Checked in a Linux container with desktop Chrome as the phone: connection
over a direct path, video, both buttons, drag, zoom, clutch, aiming with simulated sensors, release
on a lost phone. `koffi` works in Electron on Linux. The Windows driver was run in Node under Wine
only: positions exact; buttons not verified there. It uses `mouse_event` because `SendInput` hung in
that Wine. Electron on Linux also ignores the request to leave the pointer out of the video. Chrome
has `DeviceMotionEvent.requestPermission` too, so the question is not only for iPhones. The user
tried it on Windows with an Android phone: works as expected; aiming, latency and clicking are fine
with the default values (no measurements were sent). Asked for: the outline, moved from step 9 to
step 7, and aim while touching, added to steps 3 and 6.

## 2. Session and messages

**Goal:** the wire between phone and server (DESIGN 6.4).
**Deliverables:** `packages/collab-session/` copied from inksplat with a provenance header and
`NOTICE`, own protocol id and invite fragment; `packages/protocol/`: message types, validation of
every message, the link and its parser, the version check, the safety code.
**Tests:** `session` (the copied unit tests that apply), `protocol` (hostile and random input
refused, link round trip, version mismatch names the side to update, code independent of order).
**Result:** done as planned. The copy also got `isolateGuests` and `setVideoPeer`: phones do not learn of
each other, and only the allowed one gets video.

## 3. Motion model

**Goal:** all movement as pure functions (DESIGN 4.2, 4.4, 5).
**Deliverables:** `packages/motion/`: `AimFilter`, `Gestures`, `PointerModel`.
**Tests:** `aim_filter` (a still, noisy, biased sensor gives no travel; both landscape rotations;
irregular sample times), `gestures` (every row of the table in 4.2, touches that leave their
control, double tap on zoom, cancelled touches, aim while touching), `pointer_model` (cursor inside
area inside display for random input; no jump on lift; edge scrolling; zoom keeps the cursor's
place; every corner of the display reachable; lost and reordered motion packets end in the same
place).
**Result:** done as planned. Lost and reordered packets are handled and tested in `control`.

## 4. Input driver

**Goal:** move the real cursor on the three systems.
**Deliverables:** `server-app/` workspace (Electron pinned, esbuild build) with `InputDriver`, its
Windows, macOS and X11 implementations and a fake; coordinate conversion for scaled and several
displays; the macOS Accessibility check; a clear refusal on Wayland.
**Tests:** `input_coordinates` (pure conversion), `input_x11` (under its own Xvfb: position and
button state read back). `CLAUDE.md` gets the exception that a private Xvfb is not the real
cursor. By hand: Windows with 150% scaling, macOS with a Retina display, a drag in a paint
program.
**Result:** done. `input_x11` is named `x11_driver`. The Windows and macOS drivers are not covered by
automated tests; Windows uses the calls the prototype proved, macOS was never run. By hand: open.

## 5. Area stream

**Goal:** the cropped, low-delay video.
**Deliverables:** `AreaStream` in the session window: capture without a picker, crop per frame,
constant output size taken from the `view` message, low-delay encoder settings, a frame when the
area moves over a still screen.
**Tests:** `area_stream` (e2e, Electron under Xvfb with a test picture: the received frame shows
the expected rectangle at several areas and zooms; no new key frame or size on zoom).
**Result:** done. Its test is part of `phone_page`: colours of the received video at several areas and
zooms, and a constant video size. Key frames are not counted. Delay from a change on the screen to
the phone page, all in software in one Linux container without a real network: 43 to 76 ms.

## 6. Phone page

**Goal:** the phone side (DESIGN 4).
**Deliverables:** `phone/`: join from the link, **Start** (motion access, full screen, wake lock),
the layout with safe areas and mirroring, view and cursor marker, connection state, texts for
portrait, refused motion access, no direct path and version mismatch; settings for hand, touch
style and aim while touching.
**Tests:** `phone_page` (e2e, Chrome with touch and simulated motion against a test server: the
messages sent for each gesture; portrait sends nothing; hiding the page releases the button; each
error text; accessibility).
**Result:** done, against the real app instead of a test server. Not tested automatically: the texts
for refused motion access, no path and version mismatch; accessibility.

## 7. Connecting and safety

**Goal:** from QR code to control without typing (DESIGN 6.1, 8), over the offline way, which
needs nothing published.
**Deliverables:** in `server-app/`: the QR window, the choice of network address, `LocalServer`
with its certificate, **Allow** with the safety code, tray, **Stop** and its global shortcut,
reconnection, button release on silence, macOS permission screens; the QR window kept out of
captures; `Outline`.
**Tests:** `qr_code` (the drawn code decodes to the link, also at the smallest window size),
`local_server` (serves only its files and the rendezvous; other paths, methods and large bodies
refused; key readable only by the user; same certificate and port after a restart), `pairing`
(no input or video before **Allow**; a second phone refused; reconnect without a question; a new
token after **Stop**), `control` (release after silence, the real mouse), `outline` (where the border
goes), `connect` (e2e: Chrome opens the decoded link and
moves the fake driver's cursor and draws). By hand: scanning with the iPhone and Android cameras,
the certificate warning, no internet at all.
**Result:** done over the offline way. The shortcut pauses and resumes (Ctrl+Alt+G). `outline` is part of
`input_coordinates` and `phone_page`. By hand on Windows and Android: open. The outline was seen on
Linux only, where it is drawn outside the area.

## 8. Online way

**Goal:** the default connection, without a certificate warning (DESIGN 6).
**Deliverables:** `.github/workflows/pages.yml` publishing the phone page per protocol version;
tracker rendezvous; the switch to the offline code when no tracker answers. The user turns on
GitHub Pages in the repository's settings.
**Tests:** `online` (e2e with a local fake tracker, copied from inksplat: joining, and the
offline code when the tracker is down), `site_build`. By hand: round trip time online against
offline, recorded here.
**Result:** done except by hand. The app also checks that the public page answers, so it stays usable
before the page is published. Open: merging to `main`, turning on GitHub Pages, real trackers, and
the round trip time.

## 9. Settings

**Goal:** keep choices.
**Deliverables:** settings on the computer for the outline, aim speed, smoothing and display, kept
between runs.
**Tests:** `settings` (invalid stored values fall back).
**Result:** done together with step 7.

## 10. Real use

**Goal:** precise drawing in practice.
**Deliverables:** `docs/manual-testing.md`; fixes and final *(tune)* values.
**Tests:** by hand: an inksplat session of 15 minutes on each system, handwriting at 4x zoom,
lines longer than the area, Wi-Fi turned off while drawing.
**Result:** `docs/manual-testing.md` written. The checks need a person: open, so the *(tune)* marks
stay.

## 11. Packages and documentation

**Goal:** something a person can install.
**Deliverables:** installers for the three systems and a release workflow, as in inksplat Support;
`docs/using-gungnir.md`; README and CHANGELOG. Signing needs certificates from the user;
unsigned builds are for testing.
**Tests:** `package` (the packed app starts and refuses debugging switches).
**Result:** done. AppImage and deb were made on Linux, where the packed app was started; the Windows and
macOS installers and the release workflow never ran. Windows is x64 only, macOS has one installer per
processor: npm installs `koffi` for one processor at a time. No automatic updates.

## 12. Tablets, touch and pen

**Goal:** the phone or tablet as the computer's touch screen and pen (DESIGN 4.5).
**Deliverables:** `Contacts`, the `touch` message, `TouchDriver` for the three systems, the switch and
the tablet layout on the page.
**Tests:** `contacts`, `touch_drivers` (structures and events byte by byte), `control` (places, late
messages, everything that lifts), `phone_page` (fingers, pen, moving the area, tablet layout),
`real_touch` (the system's real input; only with `GUNGNIR_REAL_INPUT`, which CI sets). By hand:
`docs/manual-testing.md` 19 to 25.
**Result:** done except by hand. On CI's machines real Windows delivered two fingers and a pen with
pressure and tilt to a page, and Linux took the virtual devices for a touch screen and a tablet. After
the pen, Windows ignores fingers for up to a second, which suits a resting hand. macOS code never ran.

## 13. Clicking on the view

**Goal:** a mouse mode with the layout of the touch mode, without buttons for clicks (DESIGN 4.2).
**Deliverables:** clicks by finger in `Gestures`, an area that stands still in `PointerModel`, **Move
the area** in both modes, protocol 2 with the old page in `site-archive/v1`.
**Tests:** `gestures`, `pointer_model`, `control`, `protocol`, `phone_page`. By hand:
`docs/manual-testing.md` 8 to 11.
**Result:** done except by hand.

## Completion Criteria

- On Windows, macOS and Linux X11, with an iPhone and an Android phone, a person goes from
  starting the app to drawing without typing anything, online and offline.
- The delays of DESIGN section 2 are met on a normal Wi-Fi network, with the measurements
  recorded here.
- Handwriting at 4x zoom is clearly more legible than with a mouse, in the user's judgement.
- Nothing moves the cursor before **Allow**, and no failure leaves a button pressed.
- `check` and all tests pass in CI on the three systems; no *(tune)* mark is left in DESIGN.
