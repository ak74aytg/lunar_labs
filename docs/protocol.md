# Lunar Discovery protocol notes

Every statement here has a status:

- **Observed**: seen on a real watch, with the source named.
- **Standard**: defined by the Bluetooth SIG for this UUID. The watch may still behave differently.
- **Lead**: general knowledge about other products that use the same UUID. Not checked on this watch,
  so no code may rely on it.
- **Unknown**: no evidence.

## Identity

Observed (screenshots, 28 December 2026): the watch is named `LDISCOVERY2026_xxxx`, where `xxxx`
matches the last two bytes of its Bluetooth address. Characteristic `2a00` returns the same name as
ASCII text.

## Services and characteristics

Observed (same screenshots). The screenshots end after `cc01`, so **this list may be incomplete**.

| Service | Characteristic | Properties | Meaning |
| --- | --- | --- | --- |
| `1800` | `2a00` | read, write | Standard: Device Name |
| `ae00` | `ae01` | writeWithoutResponse | Unknown |
| `ae00` | `ae02` | notify | Unknown |
| `6e400001-b5a3-f393-e0a9-e50e24dcca9e` | `6e400002-…` | writeWithoutResponse, write | Unknown |
| `6e400001-b5a3-f393-e0a9-e50e24dcca9e` | `6e400003-…` | notify | Unknown |
| `180d` | `2a37` | notify | Standard: Heart Rate Measurement. No value seen yet |
| `cc00` | `cc01` | notify | Unknown |

No battery service (`180f`) is in the part of the list seen so far.

### Leads

- `6e400001…` is the UUID of the UART service published by Nordic Semiconductor. Many products reuse
  it as a plain byte channel: the app writes to `…0002` and the device answers on `…0003`. The UUID
  says nothing about the contents.
- `ae00` with `ae01` and `ae02` appears in products with Jieli chips, where it can carry firmware
  updates. **Treat it as off limits**: this project does not modify firmware.

## Behavior

Observed: with notifications switched on for `ae02`, `6e400003…` and `2a37`, no value had arrived
when the screenshots were taken. How long the app had been listening, and whether a heart rate
measurement was running, is not known.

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

1. In the developer options, turn on *Bluetooth HCI snoop log* (choose the full or unfiltered log if
   asked), then turn Bluetooth off and on.
2. Use Crest for a **single** action, and write down the time and what you did.
3. Create a bug report in the developer options. The log is inside, usually
   `FS/data/misc/bluetooth/logs/btsnoop_hci.log`.
4. Turn the log off again.

The log contains the traffic of **all** Bluetooth devices in use, and may include message texts,
contacts, health data and pairing keys. A bug report contains much more. Extract only the log, and
never commit either to this repository.
