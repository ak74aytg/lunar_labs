# Lunar Companion

An independent Android companion app for the boAt Lunar Discovery smartwatch. The basics of
the boAt Wave Sigma 3 are [being tried](#other-watches). It is not affiliated with or endorsed by boAt.

The goal is to replace the boAt Crest app for connectivity and the watch functions that can be
supported. The app finds and connects your watch, and offers battery level, clock, measurements,
alarms, settings, clock faces and *find watch*. For any other device it is a Bluetooth Low Energy
explorer that shows what the device openly offers.

The watch functions speak the protocol of boAt Crest 5.7.8, as read from that app. **Confirmed on a
real watch so far:** pairing, clock, battery level, firmware version, finding the watch, reading alarms
and settings, and copying measurements without deleting them. Sleep, changing settings, alarms and
clock faces, and clearing the watch have only been tried with a simulated watch.

## Status

| Phase | State |
| --- | --- |
| 1. Discovery, connection, services, reads, notifications | Implemented, and working with a real watch |
| 2. Protocol investigation | The protocol is read from boAt Crest, and confirmed on a real watch in its basics |
| 3. Connection, information, battery and diagnostics screens | Implemented, and working with a real watch |
| 4. Measurements, alarms, settings, finding watch and phone | Implemented. Finding the watch, reading and copying work with a real watch, changing and clearing are to be confirmed |

Not supported: notifications and calls on the watch, workouts, weather, music control, emergency
contacts, adding new clock faces and firmware updates. *Clock face* only switches between those that
are already on the watch.

What is known about the watch, and the order in which to confirm it, is in
[docs/protocol.md](docs/protocol.md).

## Other watches

The app connects to any Bluetooth Low Energy device, and goes by what a device offers instead of its
name. Every watch with the data channel in [docs/protocol.md](docs/protocol.md) can be paired. Two
kinds of watches have that channel but speak different protocols, so *Pair* first finds out which one
it is. Each watch has its own pairing and measurements on the phone.

**boAt Wave Sigma 3:** according to boAt Crest it speaks the
[KaHa protocol](docs/protocol.md#the-other-protocol-kaha). The app has its basics: pairing, clock,
battery level, firmware version, clock faces, finding the watch and finding the phone. Measurements,
alarms and settings are missing. **None of this is confirmed on a real watch yet.** If pairing fails, or
the app says *Watch functions not available*, start a recording under *Observations*, connect, tap *Pair*
if it is there, and share the file. Recordings can contain health data.

## Rules the code follows

- **Two kinds of writes, and no others.** The standard notification switch (descriptor `0x2902`), and
  the commands in [docs/protocol.md](docs/protocol.md), which go to the watch's data channel.
  `GattLink` offers no way to name another characteristic. No command changes firmware, transfers
  files, resets the watch or switches it off.
- **Nothing is sent before you ask.** Values are read when you tap *Read*, and the step goal when you
  tap *Show my step goal* or open the settings. Approved notifications are
  restored after a reconnection, until you stop them or disconnect. The one exception is a watch you
  have paired: after connecting, the app logs in, sets the clock, and reads battery level and
  firmware version.
- **Measurements are deleted from the watch only if you confirm it**, and only after they are stored
  on the phone.
- **Your data stays on the phone.** Recording is off until you start it, and observations leave the
  phone only if you share them. A recording contains all that the app and the watch exchange, so also
  measurements that are copied meanwhile.
- **Unknown stays unknown.** Only UUIDs assigned by the Bluetooth SIG get a name. Vendor UUIDs and
  values are shown raw.

## Structure

```
android/ble-core/   Kotlin library with all Bluetooth logic. No React Native dependency.
android/protocol/   The watch's protocol, and storage of measurements and raw observations (SQLite).
                    Cannot reach Bluetooth by itself.
android/app/        Android app. LunarCore joins the two libraries, the bridge modules translate for
                    JavaScript.
src/ble/            Typed JavaScript client for Bluetooth. No React components.
src/watch/          The same for the functions of the watch, with formats and forms.
src/protocol/       Access to the observations, and hex tools.
src/hooks/          React state on top of the clients.
src/ui/             Building blocks such as buttons, fields and sheets, and the theme. They know
                    nothing about watches.
src/charts/         The same for charts. All calculations are in geometry.ts.
src/components/     Parts of screens that know about the watch, built from the two above.
src/screens/        One file per screen.
```

The app has three tabs. *Today* shows one day, and *Trends* compares 7 or 30 of them. Both only read
what is stored on this phone, so they work without a connection. *Watch* finds, connects and controls
the watch. Color is reserved for measurements: whatever is colored is data, and controls are not.

The three `Native*.ts` files define the bridge. React Native generates the Kotlin base classes of the
bridge modules from them, so the two sides cannot drift apart unnoticed.

## Build and run

You need Node 22.11 or newer, JDK 17 and the Android SDK (platform 37, build tools 37.0.0,
NDK 28.2.13676358, CMake 3.22.1). The app supports Android 8.0 and newer.

```bash
npm install
```

With a phone connected over USB, start Metro in one terminal:

```bash
npm start
```

and install the app from another:

```bash
npm run android
```

Use a real phone: the Android emulator has no access to real Bluetooth devices.

## Checks

```bash
npm run typecheck && npm run lint && npm test && npm run test:android
```

## Good to know

- A watch that is connected to boAt Crest usually stops advertising, so it does not show up in a
  scan. Disconnect it there first.
- Pairing the watch with this app may end its pairing with boAt Crest. It is not known whether the
  watch keeps measurements that Crest has not copied yet, so let Crest sync first.
- The watch repeats the oldest measurements until they are deleted. To get newer ones, use *Copy all
  and clear the watch*. Crest can no longer get those measurements then.
- *Forget pairing* only affects this app. The watch is not told, and Crest does it the same way.
- Reading a protected characteristic can make Android show a pairing request.
- While a device is connected, or the app tries to get it back, a notification shows that the app keeps
  running. Without that, Android freezes the app soon after you leave it, and the watch reports the
  phone as gone. The app keeps trying until you tap *Disconnect* or *Stop connecting*.
- Some phones stop apps in the background regardless. If the connection still ends, open the app's
  battery settings in Android and choose *Unrestricted*, and allow *Autostart* where the phone has it.
- *Most connected* lists the watches used before, so that connecting needs no scan by hand. The app
  looks for the chosen one by itself, so the watch has to be near and not connected elsewhere.
- If a watch looks for the phone, the app rings also in the background. The Lunar Discovery with
  firmware 0.0.8 does not seem to have that function.
- Release builds are signed with the key named by `LUNAR_STORE_FILE`, `LUNAR_STORE_PASSWORD` and
  `LUNAR_KEY_ALIAS` in `~/.gradle/gradle.properties`. Without them a release build fails.
