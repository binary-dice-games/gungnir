# Manual testing

What the automated tests cannot check: real phones and tablets, sensors, networks and screens. Do it before a
release, on Windows, macOS and Linux X11, with an Android phone and an iPhone, and record the results
in `spec/01_core_features/PLAN.md` step 10.

## Connecting

| # | Check | Expected |
|---|---|---|
| 1 | Scan the code with the camera, with internet | The public page opens without a warning; same six digits; control after **Allow** |
| 2 | **Connect without internet**, scan | One certificate warning, then as above; no warning the next time |
| 3 | A router without internet, or the phone's hotspot | The code changes to the local one by itself and works |
| 4 | Lock the phone for ten seconds; turn Wi-Fi off and on | It comes back without a question |
| 5 | A second phone scans the code | It is refused; the first goes on |
| 6 | Turn Wi-Fi off while dragging | The button is released within a second |

## Moving and drawing

| # | Check | Expected |
|---|---|---|
| 7 | Rest the phone on the table for a minute | The cursor stays still |
| 8 | Aim at the four corners of the screen with **Move the area**, in both landscape directions | All reachable, directions right |
| 9 | Tap, tap twice, tap with a second finger and drag in a file manager and a paint program | As with a mouse |
| 10 | Write a sentence at 4x zoom, and with the mouse | Clearly more legible with the phone |
| 11 | Draw a line longer than the area: hold **Move the area** while sliding | No jumps |
| 12 | An inksplat session of 15 minutes | Comfortable; no drift, no heat problem, no lost connection |

## Screen

| # | Check | Expected |
|---|---|---|
| 13 | Display at 150% (Windows) or Retina | Cursor and outline where the phone shows them |
| 14 | Two displays with different scales; choose the second | As above, on the second one |
| 15 | The outline, on Windows and macOS | Visible on the computer, not in the phone's video |
| 16 | The gear's round trip time | Under 20 ms on normal Wi-Fi, similar for both ways |

## Installed app

| # | Check | Expected |
|---|---|---|
| 17 | Install, start, connect, uninstall | Works; on macOS both permissions are explained and enough |
| 18 | **Ctrl+Alt+G**, **Stop**, closing the window | Control stops at once |

## Touch and pen

| # | Check | Expected |
|---|---|---|
| 19 | Touch mode: tap, drag and pinch in a browser's map on the computer | As on a touch screen, at the place under the finger |
| 20 | Draw with an S Pen or Apple Pencil in a paint program with pens | Thick and thin lines; no gaps in quick strokes |
| 21 | The pen above the screen, its side button, its eraser | Cursor or preview follows; right click; erases |
| 22 | Rest the hand on the tablet while drawing | No marks or clicks |
| 23 | Hold **Move the area**, turn or drag | The area moves; nothing is drawn |
| 24 | Turn Wi-Fi off while drawing | The stroke ends within a second |
| 25 | A tablet in both hands | Thumbs reach zoom, switch and buttons without moving the hands |
