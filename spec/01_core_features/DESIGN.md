# 01_core_features - a phone as a precise air mouse

Numbers marked *(tune)* are defaults the user tried in the prototype and found right on Windows with
an Android phone (section 10); they are settings or constants that may still change.

## 1. Purpose and scope

The **server**, a desktop app on the computer, lets a phone's browser control the computer's
cursor. The phone's rotation moves the cursor inside the **area**, a rectangle of the computer's
screen that is streamed to the phone, or the area itself while a button is held. Touching the
phone's screen clicks, drags and draws. The main use is drawing in inksplat or any other program.

The phone or tablet can also be the computer's touch screen and pen (section 4.5), for computers
that have none. "Phone" means both kinds of device in this document.

In the first version: one phone, one display, landscape, left and right button, zoom.

Out of scope for now: scroll, middle button, keyboard, undo button, portrait, several phones,
sound, use away from the computer's local network.

## 2. Design goals

1. **Precise lines.** Nothing but the drawing finger moves the cursor while drawing, unless the
   person holds **Move the area**.
2. **Immediate.** Targets on a normal Wi-Fi network: phone input to cursor under 20 ms, screen
   change to phone under 100 ms *(tune)*.
3. **Usable without looking at the phone's controls.** Each thumb has one side and few targets.
4. **Works with any program.** The server moves the system's own cursor.
5. **Nothing to type.** Connecting is: point the phone's camera at the QR code, tap, click.
6. **Safe.** Only a paired phone controls the computer, and a lost connection never leaves a
   button pressed.

## 3. Vocabulary

| Term | Meaning |
|---|---|
| **Area** | The captured rectangle of the display, streamed to the phone |
| **View** | The part of the phone's screen that shows the area |
| **Strip** | The control column beside the view |
| **Aim** | Moving the cursor, or the area, by rotating the phone |
| **Fine** | Moving the cursor with a finger on the view |
| **Zoom** | Largest area width divided by current area width; 1 is the largest area |

## 4. Phone interaction

### 4.1 Layout: landscape, two thumbs

```
┌──────┬─────────┬─────────────────────────────────────┐
│      │  Mouse  │                                     │
│  ↑   │  Touch  │                                     │
│  in  ├─────────┤               VIEW                  │
│      │         │        (the streamed area)          │
│ zoom │  MOVE   │                                     │
│      │  THE    │   right thumb: click, drag, draw    │
│  out │  AREA   │                                     │
│  ↓   │         │                                     │
│      │         │                                     │
└──────┴─────────┴─────────────────────────────────────┘
```

- The strip has two columns: the zoom slider at the outer edge, over the full height, and beside
  it the switch of section 4.5 and **Move the area**. Both modes have the same controls.
- The strip is beside the view, not over it: controls and left thumb hide nothing of the area.
- The area has the aspect ratio of the **view**, not of the whole phone screen. On a 19.5:9
  phone a strip of 18% of the width leaves a 16:9 view, so zoom 1 shows a whole 16:9 monitor.
- The buttons column is about twice as wide as the zoom column, which is at least 44 CSS pixels
  wide *(tune)*. Both stay clear of the notch (safe area insets).
- The zoom column is where phones detect the "back" swipe: the page prevents the browser's own
  touch gestures and keeps no history entry to go back to.
- A touch belongs to the control where it began until it ends: sliding off **Move the area**
  does not release it.
- A setting mirrors the layout for left-handed people (zoom at the right edge). Both
  landscape rotations work; motion is converted to screen axes with the current screen angle.
- Held in portrait, the page asks to turn the phone and sends no input. Where the browser allows
  it, the page goes full screen and locks landscape; iPhones do not allow the lock.

### 4.2 Moving the cursor and clicking

| Finger on the view | Move the area | Rotation | The finger's movement |
|---|---|---|---|
| No | Up | Moves the cursor (**aim**); the area stands still | - |
| No | Held | Moves the area, the cursor with it | - |
| Yes | Up | Ignored | Drags, i.e. draws (**fine**) |
| Yes | Held | Moves the area, the cursor with it | Drags, i.e. draws |

- **The area moves only while "Move the area" is held.** Otherwise the cursor stops at its edges,
  whether rotation or a finger moves it. While the area moves, the cursor keeps its place in the
  view; with a finger down that makes a drag or a line as long as the display.
- **The edges are the clutch:** movement against them is dropped, so turning on and back re-centres
  the wrist.
- **A finger is the left button.** A tap clicks, two taps double click. The press is sent once the
  finger has moved 5 pixels, rested for 200 ms or lifted *(tune)*, because until then it may become
  a right click. The line still starts where the finger went down.
- **A second finger is the right button**, as long as the first one has not moved. If the first one
  rested long enough to press the left button, that is let go first. During a drag, other
  fingers do nothing.
- **The finger works as on a touchpad**: the cursor moves by the finger's travel
  instead of jumping under it. The finger need not cover the target, and lifting and touching
  again continues from the same place. The gain is 1 in the view: the cursor moves as far on the
  view as the finger does, so zoom alone sets the precision. **Direct touch** (the cursor goes to
  the finger) is a setting.
- **Aim while touching** is a setting, off by default: rotation then moves the cursor also while a
  finger is on the view.
- After the finger lifts, aiming fades in over 150 ms *(tune)* without a jump; after a tap it first
  waits 300 ms *(tune)*, so that both clicks of a double click hit the same place.
- Touching jolts the phone. A touch while aiming undoes the rotation of the last 80 ms *(tune)*.

### 4.3 The outline on the computer

While a phone is connected, a coloured border on the display shows the area. It lets clicks
through, stays above other windows and can be turned off. Windows (10 version 2004 or newer) and
macOS leave it out of every capture, so neither the phone nor people in a call see it. Elsewhere it
is drawn just outside the area, so the phone does not see it; at the display's edges it is then cut.

### 4.4 Zoom

The zoom column is a relative slider: the thumb goes down anywhere in it, up zooms in, down zooms
out.

- The scale is logarithmic: equal travel gives equal zoom ratio. The column's full height covers
  the whole range, 1 to 8 *(tune)*.
- Zoom keeps the cursor at the same place of the view, except where the area meets the
  display's edge.
- **A double tap switches between the last two levels**, an overview and a detail level.
- Aiming goes on while zooming.
- Zooming is ignored while a button is held.
- Aim speed follows the area: at higher zoom the same rotation moves the cursor less
  (proportional to `zoom^-0.5`, *tune*).

At about 4x to 5x a phone's view shows a 24-inch monitor at its physical size: one centimetre of
thumb is one centimetre on the monitor. More zoom is finer than a hand at the monitor.

### 4.5 Touch and pen

A two-way switch above **Move the area** chooses what the phone is; it is also a setting (`inputMode`),
the same on both sides, and kept.

- **Mouse:** everything above.
- **Touch, pen:** what touches the view touches the computer at that place of the area: up to ten
  fingers, and a pen with pressure, tilt, side button, eraser and hovering, as far as the device
  reports them.

In touch mode:

- While **Move the area** is held, rotation and a finger on the
  view move the area, the picture going with the finger, and nothing reaches the computer.
  Otherwise the area stands still: a touch must land where it was aimed.
- While a pen is near, fingers do not count: they are the hand that holds it.
- The phone sends the state of all contacts, not changes, so a lost message heals with the next
  one. The pen's part is its path since the message before, because browsers bundle several samples
  per picture. Presses and lifts go over the reliable channel.
- Everything is lifted in the cases in which buttons are released (section 8), and on a change
  of mode.

| System | Touch | Pen | How |
|---|---|---|---|
| Windows 10 1809 or newer | Yes | Yes | Synthetic pointer devices |
| Linux X11 | Yes | Yes | Virtual devices through `/dev/uinput`, which needs a permission |
| macOS | One finger, as the mouse | Pressure and tilt | Tablet fields of mouse events; programs cannot touch |

Where a system refuses, pen and first finger work as the mouse, and both sides say what is missing.

**Tablets.** From 800 x 540 CSS pixels on, zoom and buttons are in the lower part of the strip, no
higher than a thumb reaches from the edge at which a tablet is held. Everything else is the same.

## 5. Architecture

```
 Phone browser (page: section 6)               Computer (Electron app)
┌───────────────────────────────┐            ┌──────────────────────────────────┐
│ sensors -> AimFilter ─┐       │   fast     │ session window                   │
│ touches -> Gestures ──┴─ Input├───────────►│   Input ──► main: Control        │
│                               │  reliable  │              │        │          │
│ zoom, buttons ────────────────┼───────────►│              ▼        ▼          │
│                               │   video    │         InputDriver  area, cursor│
│ view <─ video, cursor marker  │◄───────────┤ capture ─► crop ─► encode        │
└───────────────────────────────┘            └──────────────────────────────────┘
```

1. The server starts and shows the QR code; the phone scans it, joins and is allowed
   (section 6.1).
2. The phone page's **Start** tap turns on motion access, full screen and the wake lock.
3. The server sends video and accepts input once the phone is allowed.
4. The phone filters motion and touches where the sample times are known. The server owns the
   true state: cursor, area, zoom and buttons.
5. The server captures the display once, crops each frame to the area and encodes the crop at a
   constant output size, so zoom never restarts the encoder.

Planned modules:

| Module | Role and invariants |
|---|---|
| `AimFilter` | Rotation speed to smoothed travel: bias removal, dead zone, One Euro filter. Pure; takes sample times |
| `Gestures` | Touches to finger travel, zoom and buttons (section 4). Pure state machine |
| `PointerModel` | Travel to cursor and area. The cursor is always inside the area, the area inside the display. Pure |
| `Control` | Main process: applies the allowed phone's messages to `PointerModel`, moves the cursor, releases buttons on silence, yields to the real mouse. Knows nothing of Electron |
| `Pairing` | Main process: which phone is waiting, allowed or refused (section 6.1). Pure state machine |
| `InputDriver` | Moves the cursor and presses buttons; one implementation per system and a fake for tests |
| `Contacts` | Pointer events to the state of fingers and pen (section 4.5). Pure |
| `TouchDriver` | Touches and draws; one implementation per system, one on top of the mouse, and a fake. Open only while a phone is in touch mode, because it adds devices to the computer |
| `AreaStream` | Capture, crop and encode |
| `LocalServer` | Offline connections: serves the phone page and carries the connection messages over HTTPS (section 6.3) |
| `Outline` | The border of section 4.3: one transparent window over the whole display, in which the border moves (moving a window lags and flickers) |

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

### 6.1 Connecting with the QR code

1. The app opens with the QR code as large as its window allows, black on white in any theme,
   and one line of text: "Point your phone's camera at this code". Below it, the state of the
   connection, **Connect without internet** and **Copy link**.
2. The phone's own camera app recognises the code and opens the page in the browser. Nothing is
   installed or typed. Offline, the person first accepts the certificate warning; the app shows
   how, for iPhone and Android.
3. The page connects by itself and shows one button, **Start**. The browser gives motion access
   and full screen only after a tap.
4. The computer asks "Allow this iPhone to control the mouse?" with a six-digit safety code that
   the phone shows too. The person compares them and clicks **Allow**. Both sides compute the
   code from the connection, as in inksplat Support.
5. The window hides to the tray, whose menu has **Connect a phone** (the QR code again),
   **Pause**, **Stop** and **Quit**. On Linux it is minimised instead.

Rules:

- The code holds only the page's address and a random token in the fragment, which browsers do
  not send to the web server. Trackers are built into the page, to keep the code easy to scan.
- The app shows the online code only once the page answers and a tracker knows the room, and the
  offline code by itself when that takes more than 8 seconds. A room has one way only, so changing
  it makes a new token. The person's choice is kept. The offline address is the
  one of the network in use; with several (VPN, virtual machines) the app lists them to choose.
- The token admits one phone. While it is connected nobody else can join. The same phone page
  reconnects with it, without a new scan or **Allow**, after a network drop or a phone lock:
  it keeps a random key in session storage that the app remembers until it quits. The key is its
  peer id, so `collab-session` never tells one phone about another (`isolateGuests`).
- **Stop** makes a new token and forgets the phone.
- The device name in the question ("iPhone", "Android tablet") comes from the browser; it is a
  hint, not proof.
- The QR window is left out of screen captures where the system can (Windows, macOS): gungnir is
  used while sharing a screen, and others in the call could scan it. **Allow** is the protection
  that works everywhere.

### 6.2 Both ways

- Browsers give motion data only to secure pages, so a plain `http://` address is not possible.
- **Latency:** once connected, input and video go directly between the devices over the local
  network. The input channel is unordered and never retransmits, so a lost packet does not delay
  the next ones as it would on a WebSocket; that is why offline connections use WebRTC too.
- **Direct path only:** no STUN and no TURN servers, so only devices on the same network
  connect. The phone shows whether the path is direct and its round trip
  time. If the devices cannot reach each other (guest Wi-Fi often isolates them), it says so.
- The app offers its real local addresses as candidates, not mDNS names, which some networks do
  not resolve.

### 6.3 Offline

- `LocalServer` is a rendezvous of `collab-session`, like the trackers. It uses plain HTTPS
  requests, not a WebSocket: iPhones have refused WebSockets to a self-signed certificate even
  after the person accepted the page (check in the prototype).
- It serves the phone page's files, which ship in the app, and the rendezvous, nothing else. It
  runs only while the offline QR code is shown or an offline phone is connected.
- It listens on the same port every time when that port is free, because a phone accepts a
  certificate for one address and port.
- The certificate and its key are made on first use, are different on every computer, are readable
  only by the user, and are kept so the phone need not warn again. A new local address of the
  computer can make it warn again.
- The app shows a short explanation of the warning next to the QR code, with the certificate's
  fingerprint.
- Known limit: someone who controls the local network can replace a page whose certificate the
  person accepts unseen. The online way does not have this risk, which is one reason it is the
  default.

### 6.4 Messages

Messages, all validated by the server:

| Channel | Message | Contents |
|---|---|---|
| fast | motion | Sequence number; **total** aim and finger travel since joining; where the finger is, with direct touch; whether **Move the area** is held |
| reliable | button | Which, down or up, and the totals at that moment |
| fast; reliable for presses and lifts | touch | Sequence number; all fingers; the pen's path since the message before |
| reliable | zoom | The level |
| reliable | view | The view's size and pixel ratio, from which the area's shape follows |
| reliable | set | One setting changed on the phone; only those that concern the phone |
| reliable, to phone | allow, cfg, paused | The phone is allowed; the settings and what does not work here in touch mode; input is paused |
| fast, to phone | state | Cursor and area, zoom |

Totals instead of differences make a lost motion packet harmless. A button message applies its
totals first, so a line starts and ends where the finger was. The first motion after it goes over the
reliable channel too, so it cannot overtake the press.

## 7. Design decisions

- **No buttons for left and right click.** The first version had them under the left thumb, and
  rotation moved cursor and area together. The user found clicking with one hand and moving with the
  other unintuitive.
- **Landscape only.** The second thumb moves the area and zooms without modes; portrait has room for
  one thumb, or a view too small to draw in, and would need a second set of controls. Monitors are
  landscape too. The area's shape comes from the `view` message and is never assumed to be
  landscape, so portrait can be added later.
- **The QR code comes first; the only question is on the computer.** Rejected: a PIN typed on the
  phone (typing), no question at all (anyone who sees the code, also in a shared screen, could
  take the mouse).
- **`InputDriver` calls the system's own functions through `koffi`** (MIT, prebuilt for the three
  systems): `mouse_event` on Windows, `CGEvent` on macOS, XTest on Linux X11. Rejected: robotjs and
  the nut.js forks, whole automation libraries for the three calls needed. The prototype
  confirms it inside Electron.
- **Two ways to connect.** Offline use must work, which GitHub Pages and trackers cannot give.
  Rejected: offline only (every new phone meets a certificate warning), a real certificate for a
  local address (its private key would ship in the app, or renewing it needs internet).
- **Zoom at the outer edge, the button beside it.** The user finds it more natural than one
  column for both; the slider also gets the full height, so it is finer.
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
- The server releases every button, finger and pen when the phone disconnects, hides its page, or sends nothing
  for 500 ms *(tune)*; the phone sends motion every 100 ms even when
  nothing moves.
- Settings are kept by the server only; both sides show them and either can change them.
- When the real mouse moves, gungnir takes over its position instead of fighting it.
- The person at the computer can always stop: a visible **Stop**, and a global shortcut
  (Ctrl+Alt+G) that pauses and resumes.
- Coordinates are display pixels in the model; only `InputDriver` converts to the system's units
  (scaling differs per system and display).
- macOS needs the Accessibility and Screen Recording permissions; the app explains both before
  asking.
- Linux support starts with X11. Wayland needs the desktop portal for input and capture.

## 9. Integration boundaries

- `collab-session` is copied from inksplat into `packages/`, with provenance and a `NOTICE`
  entry. gungnir uses its own protocol id and invite fragment.
- inksplat is only one of the programs drawn in; gungnir has no special knowledge of it.
- The phone page is published on GitHub Pages and shipped in the app, from the same build. An app
  and a page of different protocol versions must refuse each other with a message that says which
  to update.

## 10. Prototype

`spikes/feel`, tried by the user on Windows with an Android phone: aiming, latency, clicking and zoom
work as expected with the default values, connected offline with the self-signed certificate. The
user asked for the outline (4.3) and aim while touching (4.2). That was with the first controls
(section 7); the present ones are still to be tried. Still to be checked: iPhone, macOS,
and a network without internet.

## 11. Open questions

1. Chrome plans to ask before a public page connects by WebRTC to devices on the local network
   (Local Network Access). The online page would then need one more tap; the offline way would not.

2. The video contains the system's cursor, one video delay late, and Chrome (and Electron on Linux)
   ignores the request to leave it out (inksplat `spec/06_static_presenter/DESIGN.md`). The phone
   draws its own immediate marker as well. Does a capture path without the cursor exist?
3. Should the crop have a margin, so the phone can move the view before new video arrives? It needs
   each frame matched to its area. The prototype's latency did not ask for it.
