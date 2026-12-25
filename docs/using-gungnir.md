# Using gungnir

## Connect

1. Start gungnir on the computer (from source: `npm install`, then `npm start`). Windows asks
   whether it may use the network the first time: allow private networks.
2. Point the phone's camera at the QR code and open the link. Phone and computer must be on the
   same network.
3. Only without internet: the first time, the phone warns about the certificate, because the page
   comes from your computer.
   Android: **Advanced**, **Proceed**. iPhone: **Show Details**, **visit this website**.
4. Tap **Start** and turn the phone sideways.
5. Compare the six digits on both screens and click **Allow** on the computer.

With internet, the code opens a public page; without it, or with **Connect without internet**, a page
from your computer. Mouse and video go directly between phone and computer either way. Over the
internet, public WebTorrent trackers introduce the two: they see both internet addresses and
encrypted messages, not the code's secret.

After a lost connection or a reload the phone comes back without a question. **Stop and
disconnect** forgets it and makes a new code.

## Controls

| On the phone | On the computer |
|---|---|
| Turn it | The cursor moves inside the outlined area, which stands still |
| Hold **Move the area** and turn it | The area moves, and the cursor with it |
| Tap the video | Click; tap twice for a double click |
| Slide on the video | Drag or draw. Turning does nothing meanwhile |
| Tap with a second finger while the first one rests | Right click |
| Hold **Move the area** and turn it while sliding | Drag or draw across the whole screen |
| Slider at the left edge | Zoom; tap it twice to switch between two levels |
| Gear | Settings of the phone |

The cursor stops at the edges of the area. When your wrist is turned too far, turn on against an edge
and back: the cursor follows from there.

On a tablet the controls are in the lower corner, where the thumb is.

## Touch and pen

Tap **Mouse / Touch, pen** above **Move the area**. What touches the video now touches the computer at that
place: several fingers, or a pen with pressure, tilt, side button and eraser.

Hold **Move the area** to go elsewhere: turn the phone, or drag the video with another finger. The
zoom works as before; zoom in for finer lines.

| Computer | Fingers | Pen |
|---|---|---|
| Windows 10 (1809) or newer | All | With pressure |
| Linux (X11) | All, after the step below | With pressure, after the step below |
| macOS | One, as the mouse | With pressure |

Pressure needs a device with an active pen, for example an S Pen or an Apple Pencil. With a plain
rubber stylus the pen is a finger. The program on the computer must support pens too.

**Linux** lets programs make a touch screen and a pen only with permission. To give it to the person
at the computer, then log out and in:

```sh
echo 'KERNEL=="uinput", SUBSYSTEM=="misc", TAG+="uaccess", OPTIONS+="static_node=uinput"' |
  sudo tee /etc/udev/rules.d/60-gungnir.rules
echo uinput | sudo tee /etc/modules-load.d/gungnir.conf
sudo modprobe uinput
sudo udevadm control --reload && sudo udevadm trigger /dev/uinput
```

Every program you run can then make input devices. Without it, touch and pen work as the mouse.

**Ctrl+Alt+G** on the computer pauses and resumes. Buttons, fingers and pen are released when the phone is silent
for half a second.

## Settings

The window on the computer has all of them, the phone's gear those that concern the phone.

- **The phone or tablet works as:** a mouse, or a touch screen and pen.
- **Turning also moves the cursor while touching:** the gyroscope keeps working under the finger.
- **The finger works like a touch screen:** the cursor jumps under the finger.
- **Degrees across the screen:** fewer degrees, faster aim.
- **Quick or smooth aim:** lower values are smoother and slower to follow.
- **Dead zone for tremor:** rotation slower than this does nothing.

## Problems

- **The phone does not reach the computer:** check the network and the computer's firewall. Guest
  networks often keep devices apart; the phone's hotspot works. With several networks (VPN, virtual
  machines) choose the right one under the code. If the browser asks for access to devices on your
  network, allow it.
- **Turning the phone does nothing:** the gear shows the motion samples per second. If it is 0, allow
  motion sensors for the page in the browser's settings.
- **Windows does not react to clicks in one program:** programs run as administrator accept input
  only from others that are too.
- **Windows ignores a finger right after the pen:** it takes it for the hand that draws. Wait a
  second.
- **Linux:** needs an X11 session, not Wayland.
- **macOS:** allow gungnir under Accessibility and Screen Recording in System Settings, then start
  it again.
