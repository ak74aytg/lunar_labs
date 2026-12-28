# Lunar Discovery protocol notes

Every statement here has a status:

- **Observed**: seen on a real watch, with the source named.
- **Standard**: defined by the Bluetooth SIG for this UUID. The watch may still behave differently.
- **Lead**: general knowledge about other products that use the same UUID. Not checked on this watch,
  so no code may rely on it.
- **Unknown**: no evidence.

## Identity

Observed (screenshots and recording A, 28 December 2026): the watch is named `LDISCOVERY2026_xxxx`,
where `xxxx` matches the last two bytes of its Bluetooth address. The advertised name ends with an
extra zero byte. Characteristic `2a00` returns the name as ASCII text without it.

## Services and characteristics

Observed (recording A). This is the complete list the watch declares. Handles are the value handles
Android reported, and may differ in other firmware versions.

| Service | Characteristic | Handle | Properties | Meaning |
| --- | --- | --- | --- | --- |
| `1800` | `2a00` | 3 | read, write | Standard: Device Name |
| `ae00` | `ae01` | 6 | writeWithoutResponse | Unknown |
| `ae00` | `ae02` | 8 | notify | Unknown |
| `6e400001-b5a3-f393-e0a9-e50e24dcca9e` | `6e400002-…` | 34 | writeWithoutResponse, write | Unknown |
| `6e400001-b5a3-f393-e0a9-e50e24dcca9e` | `6e400003-…` | 36 | notify | Unknown |
| `180d` | `2a37` | 146 | notify | Standard: Heart Rate Measurement. No value seen yet |
| `cc00` | `cc01` | 194 | notify | Unknown |

The watch has **no** standard battery service (`180f`) and **no** device information service
(`180a`). If battery level and firmware version are available, it is through another channel.

### Leads

- `6e400001…` is the UUID of the UART service published by Nordic Semiconductor. Many products reuse
  it as a plain byte channel: the app writes to `…0002` and the device answers on `…0003`. The UUID
  says nothing about the contents.
- `ae00` with `ae01` and `ae02` appears in products with Jieli chips, where it can carry firmware
  updates. **Treat it as off limits**: this project does not modify firmware.

## Behavior

Observed (recording A): no notification arrived on any subscribed channel. The recording covers at
least 139 s on `2a37`, 37 s on `6e400003…` and 34 s on `cc01`. `ae02` was not subscribed. The
recording has no notes, so it is **unknown** whether a heart rate measurement ran or a button was
pressed during that time.

## Commands and responses

Unknown. None has been captured.

An entry needs the raw bytes of request and response, how they were captured, what the user did at
that moment, and at least two captures that agree. Leave fields without evidence marked unknown.

## Collecting evidence

### With Lunar Companion

Open *Observations* and start recording, connect, and switch on notifications. Add a note right
before each action (press a button, start a heart rate measurement, put the watch on the charger).
Then share the file.

### From the official app

Commands can only be learned from what boAt Crest sends. Android can log this phone's own Bluetooth
traffic, without touching Crest or its account:

1. Disconnect the watch in Lunar Companion.
2. In the developer options, turn on *Bluetooth HCI snoop log* (choose the full or unfiltered log if
   asked), then turn Bluetooth off and on. The log must include the moment the watch connects.
3. Open Crest and let it connect. Wait a minute without touching anything, so that the initial sync
   can be told apart from what follows.
4. Do a few simple actions about 30 seconds apart, and write down the time of each. Good first ones:
   look at the battery level, use *find my watch*, start a heart rate measurement. Do not start a
   firmware update.
5. Create a bug report in the developer options and copy it to your computer.
6. Turn the log off again.
7. On the computer, keep only the watch's traffic:

   ```bash
   python3 tools/extract_watch_traffic.py bugreport.zip AA:BB:CC:DD:EE:FF
   ```

   Use the address Lunar Companion shows for the watch. The result is `watch-traffic.jsonl`.

The log contains the traffic of **all** Bluetooth devices in use, and may include message texts,
contacts, health data and pairing keys. A bug report contains much more. Share only the extracted
file, look through it first, and never commit any of these to this repository. The extracted file
can still hold what Crest sent to the watch, such as notification texts or account identifiers.
