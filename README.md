# Lunar Companion

An independent Android companion app for the boAt Lunar Discovery smartwatch. It is not affiliated
with or endorsed by boAt.

The long-term goal is to replace the boAt Crest app for connectivity and the watch functions that
can be supported. Today it is a Bluetooth Low Energy explorer: it finds devices, connects to one
you choose, and shows what that device openly offers.

## Status

| Phase | State |
| --- | --- |
| 1. Discovery, connection, services, reads, notifications | Implemented. Tested on Android 13 with a simulated peripheral, not yet with a real watch |
| 2. Protocol investigation | Not started. Needs observations from the real watch |
| 3. Connection, information, battery and diagnostics screens | Not started, apart from the two phase 1 screens |

SQLite is planned but not included yet, because nothing is stored before phase 2.

## Rules the code follows

- **No characteristic writes.** `GattLink` has no such operation. The only value written to a device
  is the standard notification switch (descriptor `0x2902`), after you confirm.
- **Nothing happens by itself.** Values are read when you tap *Read*. Approved notifications are
  restored after a reconnection, until you stop them or disconnect.
- **Unknown stays unknown.** Only UUIDs assigned by the Bluetooth SIG get a name. Vendor UUIDs and
  values are shown raw.

## Structure

```
android/ble-core/   Kotlin library with all Bluetooth logic. No React Native dependency.
android/app/        Android app, and the bridge between ble-core and JavaScript.
src/ble/            Typed JavaScript client. No React components.
src/hooks/          React state on top of the client.
src/screens/        Discovery screen and device screen.
```

`src/ble/NativeLunarBle.ts` defines the bridge. React Native generates the Kotlin base class of
`LunarBleModule` from it, so the two sides cannot drift apart unnoticed.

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
- Reading a protected characteristic can make Android show a pairing request.
- The connection lives as long as the app process. There is no background service yet, so Android
  may end it while the app is in the background.
- Release builds are signed with the public debug key from the React Native template. Create your own
  key before distributing the app.
