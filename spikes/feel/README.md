# Prototype: how gungnir feels

Throwaway code for step 1 of `spec/01_core_features/PLAN.md`. Windows computer, Android phone with
Chrome. (Linux X11 works too; there is no mouse control for macOS.)

There is no **Allow** question: whoever has the QR code controls the mouse until you close the
app. Use it on your own network only, and do not share your screen while the code is visible.

## Run

Needs Node.js 22.12 or newer. The first start downloads Electron.

```sh
cd spikes/feel
npm install
npm start
```

1. Put the phone on the same network as the computer.
2. If Windows Firewall asks, **allow** Electron on the kind of network you are on. If you miss the
   question: Windows Security > Firewall > Allow an app > Electron.
3. Point the phone's camera at the code and open the link in Chrome.
4. Chrome says the connection is not private: **Advanced**, then **Proceed**. This is expected; the
   certificate is made by your computer.
5. Tap **Start**, allow motion access if asked, and turn the phone sideways.

**Ctrl+Alt+G** pauses and resumes. Closing the window quits. The mouse keeps working: move it and
gungnir follows.

If the phone does not connect: the page does not load (firewall, other network, or a different
**Network address** in the app), or it says "no direct path" (guest Wi-Fi often isolates devices).

## Use

| | |
|---|---|
| Turn the phone, nothing touched | Moves the cursor and the area |
| Right thumb on the video | Area stops; the thumb moves the cursor without clicking |
| Left thumb on **Left**, right thumb moves | Draws |
| Left thumb slides on the left edge | Zoom; a double tap goes between two levels |

## What to try

1. **Delays:** note the round trip; press **Measure video delay** (keep the app's window in front).
   Try 30 and 60 frames per second, and the codecs H264 and VP8.
2. **Aim:** is the direction right? (If not, tick **Invert**, and say so.) Go to small targets and
   the corners. Adjust degrees, smoothness and dead zone. Does it creep when held still?
3. **Clutch:** touch the video, turn back, lift. Does the cursor jump?
4. **Buttons:** aim at a small icon and press **Left** without touching the video. Does the press
   move the cursor? Adjust "Undone when a button is pressed".
5. **Zoom:** zoom out, swing over, zoom in. Does sliding on the edge ever trigger Android's back
   gesture?
6. **Precision:** open **Practice sheet**, trace every shape with the phone as touchpad, with direct
   touch and with the mouse (choose which in its bar), at zoom 1 and 4. Write a sentence too.
7. **inksplat:** draw on a real board.
8. **Pointer:** do two pointers in the video disturb you? Compare with the marker off.
9. **Offline:** unplug the router from the internet, or use a hotspot, and connect again.

Then press **Copy settings and results** and send the text with your impressions.

Known limits: programs running as administrator ignore the mouse unless this one does too.

## Automatic check

`check.mjs` runs the app under Linux X11 with a desktop Chrome as the phone; its header says how.
