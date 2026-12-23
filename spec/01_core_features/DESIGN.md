# 01_core_features - a phone as a precise air mouse

Numbers marked *(tune)* are starting values for the prototype (section 10).

## 1. Purpose and scope

The **server**, a desktop app on the computer, lets a phone's browser control the computer's
cursor. The phone's rotation moves the cursor and the **area**, a rectangle of the computer's
screen that is streamed to the phone. Touching the phone's screen moves the cursor precisely
inside the area. The main use is drawing in inksplat or any other program.

In the first version: one phone, one display, landscape, left and right button, zoom.

Out of scope for now: scroll, middle button, keyboard, undo button, portrait, several phones,
pen pressure, sound, use away from the computer's local network.

## 2. Design goals

1. **Precise lines.** Nothing but the drawing thumb moves the cursor while drawing.
2. **Immediate.** Targets on a normal Wi-Fi network: phone input to cursor under 20 ms, screen
   change to phone under 100 ms *(tune)*.
3. **Usable without looking at the phone's controls.** Each thumb has one side and few targets.
4. **Works with any program.** The server moves the system's own cursor.
5. **Safe.** Only a paired phone controls the computer, and a lost connection never leaves a
   button pressed.

## 3. Vocabulary

| Term | Meaning |
|---|---|
| **Area** | The captured rectangle of the display, streamed to the phone |
| **View** | The part of the phone's screen that shows the area |
| **Strip** | The control column beside the view |
| **Aim** | Moving cursor and area by rotating the phone |
| **Fine** | Moving the cursor with the thumb on the view |
| **Zoom** | Largest area width divided by current area width; 1 is the largest area |

## 4. Phone interaction

### 4.1 Layout: landscape, two thumbs

```
┌──────┬─────────┬─────────────────────────────────────┐
│      │         │                                     │
│  ↑   │  RIGHT  │                                     │
│  in  │  click  │               VIEW                  │
│      │         │        (the streamed area)          │
│ zoom ├─────────┤                                     │
│      │         │   right thumb: move the cursor      │
│  out │  LEFT   │                                     │
│  ↓   │  click  │                                     │
│      │         │                                     │
└──────┴─────────┴─────────────────────────────────────┘
```

- The strip has two columns: the zoom slider at the outer edge, over the full height, and beside
  it the two buttons, one above the other, the left button below.
- The strip is beside the view, not over it: controls and left thumb hide nothing of the area.
- The area has the aspect ratio of the **view**, not of the whole phone screen. On a 19.5:9
  phone a strip of 18% of the width leaves a 16:9 view, so zoom 1 shows a whole 16:9 monitor.
- The buttons column is about twice as wide as the zoom column, which is at least 44 CSS pixels
  wide *(tune)*. Both stay clear of the notch (safe area insets).
- The zoom column is where phones detect the "back" swipe: the page prevents the browser's own
  touch gestures and keeps no history entry to go back to.
- A touch belongs to the control where it began until it ends: sliding off the left button does
  not release it.
- A setting mirrors the layout for left-handed people (zoom at the right edge). Both landscape rotations work; motion is
  converted to screen axes with the current screen angle.
- Held in portrait, the page asks to turn the phone and sends no input. Where the browser allows
  it, the page goes full screen and locks landscape; iPhones do not allow the lock.

### 4.2 Moving the cursor

| Right thumb | Left button | Rotation | Right thumb's movement |
|---|---|---|---|
| Up | Up | Moves cursor and area (**aim**) | - |
| Down | Up | Ignored | Moves the cursor (**fine**), no click |
| Down | Held | Ignored | Drags, i.e. draws |
| Up | Held | Ignored | - |

- **The thumb is the clutch.** Resting it on the view freezes the area. To re-centre the wrist:
  touch, turn back, lift. No extra button is needed.
- **The thumb works as on a touchpad**: the cursor moves by the thumb's travel
  instead of jumping under it. The thumb need not cover the target, and lifting and touching
  again continues from the same place. The gain is 1 in the view: the cursor moves as far on the
  view as the thumb does, so zoom alone sets the precision. **Direct touch** (the cursor goes to
  the thumb) is a setting.
- **At the edge of the area** while the thumb is down, the area scrolls just enough to keep the
  cursor inside, so a line can be longer than the area.
- After the thumb lifts, aiming fades in over 150 ms *(tune)* without a jump.
- Pressing a button jolts the phone. A press while aiming undoes the rotation of the last 80 ms
  *(tune)* before it freezes the area.

### 4.3 Zoom

The zoom column is a relative slider: the thumb goes down anywhere in it, up zooms in, down zooms
out.

- The scale is logarithmic: equal travel gives equal zoom ratio. The column's full height covers
  the whole range, 1 to 8 *(tune)*.
- Zoom keeps the cursor at the same place of the view, except where the area meets the
  display's edge.
- **A double tap switches between the last two levels**, an overview and a detail level.
- Aiming goes on while zooming: zoom out, swing over, zoom in is one movement.
- Zooming is ignored while a button is held.
- Aim speed follows the area: at higher zoom the same rotation moves the cursor less
  (proportional to `zoom^-0.5`, *tune*).

At about 4x to 5x a phone's view shows a 24-inch monitor at its physical size: one centimetre of
thumb is one centimetre on the monitor. More zoom is finer than a hand at the monitor.

## 5. Architecture

```
 Phone browser (page on GitHub Pages)          Computer (Electron app)
┌───────────────────────────────┐            ┌──────────────────────────────────┐
│ sensors -> AimFilter ─┐       │   fast     │ session window                   │
│ touches -> Gestures ──┴─ Input├───────────►│   Input ──► main: Pointer model  │
│                               │  reliable  │              │        │          │
│ zoom, buttons ────────────────┼───────────►│              ▼        ▼          │
│                               │   video    │         InputDriver  area, cursor│
│ view <─ video, cursor marker  │◄───────────┤ capture ─► crop ─► encode        │
└───────────────────────────────┘            └──────────────────────────────────┘
```

1. The server starts and shows a QR code of the page's link, online or offline (section 6),
   with a random token in the fragment. The phone scans it and joins.
2. The person taps **Start** on the phone; iPhones give motion access only on a tap.
3. The server shows the phone's name and a safety code; input is accepted after the person
   confirms on the computer.
4. The phone filters motion and touches where the sample times are known. The server owns the
   true state: cursor, area, zoom and buttons.
5. The server captures the display once, crops each frame to the area and encodes the crop at a
   constant output size, so zoom never restarts the encoder.

Planned modules:

| Module | Role and invariants |
|---|---|
| `AimFilter` | Rotation speed to smoothed travel: bias removal, dead zone, One Euro filter. Pure; takes sample times |
| `Gestures` | Touches to thumb travel, zoom and buttons (section 4). Pure state machine |
| `PointerModel` | Travel to cursor and area. The cursor is always inside the area, the area inside the display. Pure |
| `InputDriver` | Moves the cursor and presses buttons; one implementation per system and a fake for tests |
| `AreaStream` | Capture, crop and encode |
| `LocalServer` | Offline connections: serves the phone page and carries the connection messages over HTTPS (section 6.2) |
| `Outline` | Click-through window that shows the area's border on the display, left out of the capture where the system can (Windows, macOS) |

## 6. Connection

Phone and computer talk over WebRTC with inksplat's `collab-session`. There are two ways to
start, which differ only in where the page comes from and how the two sides find each other; the
page, the session, the messages and the latency are the same.

| | Online (default) | Offline |
|---|---|---|
| Page | GitHub Pages | `LocalServer` |
| Finding each other | Public WebTorrent trackers, sealed offers | `LocalServer`, same sealed offers |
| Needs | Internet on both devices | Only a network that joins them (a router without internet, a hotspot) |
| Certificate | Valid | Self-signed: the phone warns the first time |

The app shows the online QR code, and the offline one when it reaches no tracker or when the
person picks **Connect without internet**.

### 6.1 Both ways

- Browsers give motion data only to secure pages, so a plain `http://` address is not possible.
- **Latency:** once connected, input and video go directly between the devices over the local
  network. The input channel is unordered and never retransmits, so a lost packet does not delay
  the next ones as it would on a WebSocket; that is why offline connections use WebRTC too.
- **Direct path only:** no TURN. The phone shows whether the path is direct and its round trip
  time. If the devices cannot reach each other (guest Wi-Fi often isolates them), it says so.
- The app offers its real local addresses as candidates, not mDNS names, which some networks do
  not resolve.

### 6.2 Offline

- `LocalServer` is a rendezvous of `collab-session`, like the trackers. It uses plain HTTPS
  requests, not a WebSocket: iPhones have refused WebSockets to a self-signed certificate even
  after the person accepted the page (check in the prototype).
- It serves the phone page's files, which ship in the app, and the rendezvous, nothing else. It
  runs only while the offline QR code is shown or an offline phone is connected.
- The certificate and its key are made on first use, are different on every computer, are readable
  only by the user, and are kept so the phone need not warn again. A new local address of the
  computer can make it warn again.
- The app shows a short explanation of the warning next to the QR code, with the certificate's
  fingerprint.
- Known limit: someone who controls the local network can replace a page whose certificate the
  person accepts unseen. The online way does not have this risk, which is one reason it is the
  default.

### 6.3 Messages

Messages, all validated by the server:

| Channel | Message | Contents |
|---|---|---|
| fast | motion | Sequence number; **total** aim and thumb travel since joining; whether the thumb is down |
| reliable | button | Which, down or up, and the totals at that moment |
| reliable | zoom | The level |
| reliable | view | The view's size and pixel ratio, from which the area's shape follows |
| fast, to phone | state | Cursor and area, zoom |

Totals instead of differences make a lost motion packet harmless. A button message applies its
totals first, so a line starts and ends where the thumb was.

## 7. Design decisions

- **Landscape only**. The second thumb gives hover, click and zoom without modes
  or gestures; portrait has room for one thumb, or a view too small to draw in, and would need a
  second set of controls. Monitors are landscape too. The area's shape comes from the `view`
  message and is never assumed to be landscape, so portrait can be added later.
- **Two ways to connect.** Offline use must work, which GitHub Pages and trackers cannot give.
  Rejected: offline only (every new phone meets a certificate warning), a real certificate for a
  local address (its private key would ship in the app, or renewing it needs internet).
- **Zoom at the outer edge, buttons beside it.** The user finds it more natural than one column
  with zoom between the buttons; the slider also gets the full height, so it is finer.
- **Zoom by slider.** Rejected: pinch (needs both thumbs on the view, so no aiming or drawing
  position), plus and minus buttons (slow, coarse), tilting or moving the phone closer (fights
  with aiming), automatic zoom by aim speed (the view changes size when not asked to).
- **Rotation speed, not absolute orientation.** Heading from the compass drifts and jumps near
  metal; only relative movement is needed.
- **Crop on the computer**, not on the phone: all the bandwidth goes to what is shown, and a
  zoomed area keeps the display's full resolution.
- **Electron**, as inksplat Support: capture, WebRTC and the outline come with it, and
  the session and capture code can be reused.

## 8. Constraints and invariants

- No input is applied and no video sent before the phone is confirmed.
- The server releases every button when the phone disconnects, hides its page, or sends nothing
  for 500 ms *(tune)*; while a button is held the phone sends motion even when nothing moves.
- The person at the computer can always stop: a visible **Stop** and a global shortcut.
- Coordinates are display pixels in the model; only `InputDriver` converts to the system's units
  (scaling differs per system and display).
- macOS needs the Accessibility and Screen Recording permissions; the app explains both before
  asking.
- Linux support starts with X11. Wayland needs the desktop portal for input and capture.

## 9. Integration boundaries

- `collab-session` is copied from inksplat into `packages/`, with provenance and a `NOTICE`
  entry. gungnir uses its own protocol id and invite fragment.
- inksplat is only one of the programs drawn in; gungnir has no special knowledge of it.
- The phone page is published on GitHub Pages and shipped in the app, from the same build. An app and a page of different protocol versions
  must refuse each other with a message that says which to update.

## 10. Prototype first

Built before the plan is fixed, to answer what reading cannot:

1. Round trip time and the chosen path, on Android and iPhone, against a ping, online and
   offline.
2. Time from screen change to phone, at 30 and 60 frames per second.
3. Whether aim, clutch, press rewind and zoom feel right, and the *(tune)* values.
4. Touchpad style against direct touch, by tracing the same shapes with each and with a mouse.
5. On iPhone and Android with the self-signed certificate accepted: motion access, the
   rendezvous requests, and WebRTC with no internet at all.

## 11. Open questions

1. Which native module moves the cursor on the three systems (license, prebuilt binaries,
   maintenance)?
2. The video contains the system's cursor, one video delay late, and Chrome ignores the request
   to leave it out (inksplat `spec/06_static_presenter/DESIGN.md`). The phone can draw its own
   immediate marker, but then two are visible. Does a capture path without the cursor exist?
3. Should the crop have a margin, so the phone can move the view before new video arrives? It
   needs each frame matched to its area.
