# Lunar Discovery protocol notes

Every statement here has a status:

- **Observed**: seen on a real watch, with the source named. *Once* means that a second capture is
  still missing.
- **Standard**: defined by the Bluetooth SIG for this UUID. The watch may still behave differently.
- **Crest**: read in the official app, boAt Crest 5.7.8 for Android (version code 579). It says how
  Crest talks to watches of this family. [What is confirmed](#observed-on-the-watch) has a list of
  its own. Code that relies on the rest must cope with a watch that does not answer.
- **Lead**: general knowledge about other products that use the same UUID. Not checked on this watch,
  so no code may rely on it.
- **Unknown**: no evidence.

## Identity

Observed (screenshots, 28 December 2026): the watch is named `LDISCOVERY2026_xxxx`, where `xxxx`
matches the last two bytes of its Bluetooth address. Characteristic `2a00` returns the same name as
ASCII text. In advertisements, a zero byte follows the name.

Crest: the model is called `LUNAR_DISCOVERY_2026`, and belongs to the watch type `SMA_ULTIMA_ARISE`.

## Services and characteristics

Observed (same screenshots). The screenshots end after `cc01`, so **this list may be incomplete**.

| Service | Characteristic | Properties | Meaning |
| --- | --- | --- | --- |
| `1800` | `2a00` | read, write | Standard: Device Name |
| `ae00` | `ae01` | writeWithoutResponse | Crest: firmware updates. Off limits |
| `ae00` | `ae02` | notify | Crest: firmware updates |
| `6e400001-b5a3-f393-e0a9-e50e24dcca9e` | `6e400002-…` | writeWithoutResponse, write | Observed: messages to the watch |
| `6e400001-b5a3-f393-e0a9-e50e24dcca9e` | `6e400003-…` | notify | Observed: messages from the watch |
| `180d` | `2a37` | notify | Standard: Heart Rate Measurement. No value seen yet |
| `cc00` | `cc01` | notify | Unknown |

No battery service (`180f`) is in the part of the list seen so far.

`ae00` is **off limits**: in Crest it belongs to the update library of Jieli, the maker of the chip
(`com.jieli.jl_bt_ota`), and this project does not modify firmware. `cc00` does not appear in Crest.

## Behavior

Observed (recordings, 28 and 29 December 2026): the watch sends nothing on `6e400003…` before an app
speaks to it. Nothing was seen on `2a37`, `cc01` (two minutes) and `ae02` (seven seconds) either.
Whether a heart rate measurement was running is not known.

## Which protocol it is

Observed: the watch speaks the protocol described here, which Crest calls `com.szabh.smable3`.

Crest contains code for the watches of many makers, and loads from the internet which one belongs to
a model. Two places in the app itself name the type of this watch, `SMA_ULTIMA_ARISE`:

- Crest has a picture for the successful pairing of this model, and shows it only for that type
  (`DeviceUtils.getDevicePairingResultImage`).
- The class for that type has a special case for the chip `JL707`, which this watch has.

Everything from here to *Observed on the watch* has the status **Crest**.

## Messages

Both directions use the same format. Numbers are big-endian unless stated otherwise.

| Byte | Content |
| --- | --- |
| 0 | `ab` |
| 1 | `01` message, `11` answer, `31` refusal |
| 2–3 | Number of bytes from byte 6 on |
| 4–5 | CRC-16/ARC of the bytes from byte 6 on |
| 6–7 | Key: what the message is about |
| 8 | Flag: `00` update, `10` read, `20` create, `30` delete |
| 9… | Data |

An answer repeats key and flag. The data of an answer to an update is `00`. The phone sends one
request at a time, gives the watch 8 seconds and tries up to three times. This app makes two
exceptions: it never repeats a time, which would be wrong by then, nor a deletion, which could hit
records it has not read. The phone answers every message that the watch sends by itself with an
empty answer. A message can take several packets. Crest leaves the way of writing to Android, which
writes *without response* here.

| Example | Bytes |
| --- | --- |
| Read the battery level | `ab 01 00 03 fc a0 02 03 10` |
| Answer: 87 % | `ab 11 00 04 86 bd 02 03 10 57` |
| Log in as `12345678` | `ab 01 00 07 11 c8 03 02 20 12 34 56 78` |
| Answer: accepted | `ab 11 00 04 44 b8 03 02 20 00` |
| Set the time to 2026-12-29 20:05:09 | `ab 01 00 09 a9 4f 02 01 00 1a 0c 1d 14 05 09` |
| Watch looks for the phone | `ab 01 00 04 7d f0 02 13 00 00` |

These bytes were calculated with the rules above and the checksum table of Crest. They are not
captures.

## Connecting, pairing and logging in

1. Discover the services and switch on notifications of `6e400003…`.
2. Wait one second, then ask for an MTU of 512. A packet holds up to MTU − 3 bytes.
3. If the watch is not paired with the app, send `0301/20` with a random 4-byte number. Answer `00`
   means that the request has arrived. After the user has confirmed, the watch sends `0301/00`:
   `00` and a description of itself, or another first byte if the user declined.
4. Log in with `0302/20` and the number. Answer `00` means accepted.
5. Set time zone and time.

The number to log in with is the one in the description, which can differ from the one the app sent.

The watch can end the pairing with `0301/30`. Crest takes this as a factory reset of the watch, and
forgets it. The other way round, Crest forgets a watch without telling it.

Unknown: whether pairing another app ends the pairing with Crest, and whether the watch then deletes
measurements. This watch gave the number `ff ff ff ff`. If it gives the same one to every app, Crest
can still log in.

The description of the watch consists of:

- the 4-byte number to log in with
- the 2-byte keys of the measurements it has, ended by a zero byte
- zero-terminated texts: name, Bluetooth address, chip, prototype, firmware flag
- 4 bytes about GPS, buffer size and watch faces
- the zero-terminated address of the second Bluetooth radio, for calls and music
- 40 bytes that tell which functions exist, a zero-terminated default name, 91 more such bytes, and
  further fields this app does not read

| Function | Byte that is `01` |
| --- | --- |
| Reminder to drink | 6 of the first 40 |
| Find watch | 17 of the first 40 |
| Do not disturb for the whole day | 21 of the first 40, or 1 of the 91 |
| Stress measurement by schedule | 13 of the 91 |
| Raise to wake, newer kind | 36 of the 91 |
| HRV measurement by schedule | 80 of the 91 |

Crest does not check the two bytes for stress and HRV before it uses those schedules. Their meaning
is taken from their names. On the chip `JL707`, Crest offers *find watch* without looking at its byte.

## Commands this app sends

Apart from the empty answers mentioned above, this is the complete list. `Command.kt` offers no
other.

| Key | Flags | Data |
| --- | --- | --- |
| `0201` time | update | year − 2000, month, day, hour, minute, second, in local time |
| `0202` time zone | update | quarter hours from UTC, signed |
| `0203` battery | read | Answer: percent |
| `0204` firmware version | read | Answer: one byte per part |
| `0206` profile | read, update | `00` for metric; gender `00` female, `01` male, `02` other; age; height in cm and weight in kg as little-endian floats; 4 zero bytes |
| `0207` step goal | read, update | 4-byte number |
| `020e` time format | read, update | `00` 24 hours, `01` AM and PM |
| `0209` … `029c` schedules | read, update | See below |
| `0210` alarms | read, create, update, delete | See below |
| `021f` clock face | read, update | One signed byte: the number of the clock face. See below |
| `0234` find watch | update | None. Crest sends `01` to another type, `SMA_CHROME_RESILIO` |
| `0301` pairing, `0302` login | create | The number of the app |
| `0502` … `050d` measurements | read, delete | See below |

The watch sends by itself: `0203/00` battery level, `0213/00` it looks for the phone (`00` start,
otherwise stop), and `0301` as described above.

### Clock faces

Crest reads `021f` on another type, `SMA_F2`, and takes the answer as one signed byte. The library
allows an update as well. That an update carries the same byte is an **assumption**, and Crest never
sends one to this watch: it only uploads new clock faces. The description of this watch does not list
the newer keys `0227` and `026a`. So the app offers a change only after the watch has told its current
number, goes one number up or down, and then reads which number the watch shows.

### Measurements

A read returns a batch of records, and returns the same batch until it is deleted. Crest reads,
stores and deletes until nothing is left. A record starts with its time: seconds since 1 January
2000 on the watch's own clock.

| Key | Bytes | After the time |
| --- | --- | --- |
| `0502` activity | 16 | 1 byte kind of movement; steps (3 bytes); kcal × 10000 (4); metres × 10000 (4), all since midnight |
| `0503` heart rate | 6 | beats per minute, kind |
| `0505` sleep | 7 | stage, 2 bytes of movement |
| `0509` blood oxygen | 6 | percent |
| `050a` heart rate variability | 6 | milliseconds, average |
| `050d` stress | 6 | level |

Sleep stages: `01` deep, `02` light, `03` awake, `09` REM. `11` marks the start and `22` the end of a
period. Other numbers carry totals and scores. A stage lasts until the next one. This is how Crest
treats the type `SMA_ULTIMA_ARISE`. For other types it leaves out REM or calculates the stages
itself, so compare a night with the watch before you trust the result.

### Schedules

A *time window* is a switch, start hour, start minute, end hour, end minute.

| Key | Data |
| --- | --- |
| `0216` heart rate, `0253` stress, `029c` HRV | time window, interval |
| `0209` reminder to move, `0221` reminder to drink | one byte with switch (`80`) and days (`01` Monday … `40` Sunday), start, end, interval |
| `020c` raise to wake | time window |
| `0271` raise to wake, newer kind | switch for the whole day, time window, 2 zero bytes |
| `020a` do not disturb | switch for the whole day, three time windows of which Crest uses the first |

The interval is in minutes. Crest offers 30, 60, 90 and 120 for stress and HRV, and 60, 90, 120 and
150 for the reminders. For heart rate it falls back to 30. Whether the watch accepts other values is
unknown.

Watches differ in how the first byte of `020a` combines with the time window. `Settings.kt` follows
Crest for all three variants.

### Alarms

28 bytes: number, one byte with switch and days as above, year − 2000, month, day, hour, minute and a
name of 21 bytes. No days means once. Reading takes `ff` for all alarms, deleting takes a number.

## Known, but not used

Crest also knows these keys. They are listed so that nobody has to search again.

| Key | About |
| --- | --- |
| `0208`, `020b`, `020f`, `0211`, `021d` | Backlight, vibration, language, units, temperature unit |
| `0214`, `0250`, `0401`, `040a`, `0603` | Notifications and calls on the watch |
| `0219`, `021a`, `0225`, `023f`, `0240` | Sleep quality, cycle, blood oxygen schedule, heart rate alert, sleep measurement |
| `0239`, `023a`, `023b` | Goals for calories, distance and sleep |
| `024e` | Emergency contact |
| `0402`, `0403`, `0404`, `0405`, `040c`, `0601` | Music, calendar, weather, camera |
| `0504`, `0506`, `0508`, `050e`, `0529` | Blood pressure, workouts, temperature, respiratory rate |

**Off limits**, because a mistake can damage the watch or delete data: `01…` and `07…` (firmware,
files and new watch faces), `0222` (switch off), `0609` (factory test) and the flag `40` (reset).

## The other protocol: KaHa

Status **Crest** for this whole section. No watch that speaks it has been seen yet.

Crest treats the boAt Wave Sigma 3 (`WaveSigma3BleApiImpl`) as a relative of older watches made by
KaHa. They use **the same service and characteristics** `6e400001…` to `6e400003…`, but other
messages. Whether this also holds for the *Sigma 3 Curv* was not checked.

| Byte | Content |
| --- | --- |
| 0 | Group. An answer adds `80` |
| 1 | Command |
| 2–3 | Length of the whole message, little-endian |
| 4… | Data |

There is no checksum, login or number of the app. `Kaha.kt` has the complete list of messages this app
sends:

| Message | About | Answer from byte 4 on |
| --- | --- | --- |
| `00 06 04 00` | Read the time | Century, year, month, day, hour, minute, second |
| `00 87 0e 00` + 10 bytes | Set the time: century (`14` for 20), year, month, day, hour, minute, second, `+` or `-` as text, hours and minutes from UTC | `01` accepted |
| `00 86 05 00 00` | The phone runs Android | Not used |
| `00 91 14 00 01` + 15 zero bytes | Pairing is complete | Not used |
| `00 08 04 00` | Battery | Percent |
| `00 02 04 00` | Firmware version | Text |
| `02 a5 06 00 01 03` | Find watch: start, number of times | Not used |
| `02 0d 04 00` | List the clock faces | One byte, probably their number; then 2 bytes for each, little-endian |
| `02 0f 04 00` | Current clock face | 2 bytes, little-endian |
| `02 8f 06 00` + 2 bytes | Show a clock face. Crest always sends 0 as the second byte | `01` accepted |
| `81 05 05 00 01` | Answer to *find phone* | |

The watch sends `01 05` by itself when it looks for the phone: `01 01` to start, anything else to stop.

**Telling the two apart.** When the user taps *Pair*, the app sends `00 06 04 00` up to twice, and waits
2.5 seconds each time. A watch that answers speaks KaHa. Otherwise the app goes on with `0301/20`. This
order was chosen because the first bytes of the other protocol could be taken for the start of a long
KaHa message, while a KaHa message lacks the start byte `ab`. The kind is stored with the pairing, so a
paired watch only ever gets messages of its own protocol.

**Off limits**: `06 80` (Bluetooth off), `06 81` (reset), `06 82` (switch off), and everything that
uploads files or deletes clock faces.

## Sources in Crest

The file is boAt Crest 5.7.8 for Android, package `com.coveiot.android.boat`, SHA-256
`abbe8c627ee64589296366412ca50466fbdafe300ec74bbac2b1a6b0b9a13e05`. It is not in this repository, and
no code was copied from it.

| About | Where |
| --- | --- |
| Message format and checksum | `com.szabh.smable3.component.MessageFactory` |
| Keys and flags | `com.szabh.smable3.BleKey` and `BleKeyFlag` |
| Connecting, pairing, login, repetition | `com.szabh.smable3.component.BaseBleConnector` |
| Content of records, settings and the watch's description | `com.szabh.smable3.entity`, such as `BleActivity`, `BleSleep`, `BleAlarm`, `BleDeviceInfo` |
| Behavior for this watch type | `com.coveiot.android.bleabstract`: `bleimpl.SmaUltimaAriseBleApiImpl` with the classes it extends, and `services.SmaBaseBleService` |
| KaHa messages | `com.coveiot.sdk.ble`: the classes in `api.request`, and `parser.ProtocolParser` |
| Behavior of the Wave Sigma 3 | `com.coveiot.android.bleabstract`: `bleimpl.WaveSigma3BleApiImpl` with the classes it extends, and `services.LeonardoBleCmdService` |
| Watch type of the model | `com.coveiot.android.devicemodels.DeviceUtils`, `getDevicePairingResultImage` |

## Observed on the watch

Recorded with Lunar Companion on 29 December 2026, on a watch with firmware 0.0.8. The user connected,
tested battery and firmware without pairing, paired, updated the clock twice, and opened the alarms
and the settings. In a second recording that evening, the user connected twice more, tapped *Find
watch* twice, changed *raise to wake* on the watch and copied the oldest batch of measurements. All 92
messages had the right length and checksum. Answers took between 0.03 and 1.3 seconds.

| What | Request | Answer | Seen |
| --- | --- | --- | --- |
| Battery and firmware before the login | As below | None, in 8 and 24 seconds | Once |
| Pairing | `0301/20` with a number | `ab 11 00 04 44 48 03 01 20 00`, and 2.2 seconds later the description | Once |
| Login | `ab 01 00 07 b1 b2 03 02 20 ff ff ff ff` | `ab 11 00 04 44 b8 03 02 20 00` | 3 times, twice after reconnecting |
| Time zone +05:30 | `ab 01 00 04 b6 21 02 02 00 16` | `ab 11 00 04 78 a0 02 02 00 00` | 5 times |
| Time 21:41:44 | `ab 01 00 09 72 c3 02 01 00 1a 0c 1d 15 29 2c` | `ab 11 00 04 78 50 02 01 00 00` | 5 times |
| Battery: 74 % | `ab 01 00 03 fc a0 02 03 10` | `ab 11 00 04 8f 7d 02 03 10 4a` | 5 times, once with 73 % |
| Firmware: 0.0.8 | `ab 01 00 03 cc a2 02 04 10` | `ab 11 00 06 24 f5 02 04 10 00 00 08` | 3 times |
| Alarms: none | `ab 01 00 04 fd 4d 02 10 10 ff` | `ab 11 00 03 cc ad 02 10 10` | Once |
| Step goal: 10000 | `ab 01 00 03 3c a2 02 07 10` | `ab 11 00 07 88 f9 02 07 10 00 00 27 10` | Once |
| Time format: AM and PM | `ab 01 00 03 6c a4 02 0e 10` | `ab 11 00 04 7b ac 02 0e 10 01` | Once |
| Profile | `ab 01 00 03 ac a3 02 06 10` | As described, without the 4 zero bytes at the end | Once |
| Heart rate: all day, every 30 minutes | `ab 01 00 03 6c ae 02 16 10` | `ab 11 00 09 6a ab 02 16 10 01 00 00 17 3b 1e` | Once |
| Raise to wake: all day | `ab 01 00 03 5c 84 02 71 10` | `ab 11 00 0b b4 40 02 71 10 01 01 06 00 16 00 00 00` | Once |
| Do not disturb: off, 22:00 to 06:00 | `ab 01 00 03 ac a6 02 0a 10` | `ab 11 00 13 79 48 02 0a 10 00 00 16 00 06 00`, 10 zero bytes | Once |
| Reminder to move: never set up | `ab 01 00 03 5c a6 02 09 10` | `ab 11 00 09 cb c8 02 09 10`, 6 zero bytes | Once |
| Reminder to drink: never set up | `ab 01 00 03 5c b8 02 21 10` | `ab 11 00 09 75 cb 02 21 10`, 6 zero bytes | Once |
| Find watch: the user saw it work | `ab 01 00 03 00 b7 02 34 00` | `ab 11 00 03 00 b7 02 34 00`, without the usual `00` | Twice |
| Activity | `ab 01 00 03 ad 10 05 02 10` | 14 records of 16 bytes | Once |
| Heart rate | `ab 01 00 03 3d 11 05 03 10` | 11 records of 6 bytes | Once |
| Sleep: none | `ab 01 00 03 9d 12 05 05 10` | `ab 11 00 03 9d 12 05 05 10` | Once |
| Blood oxygen | `ab 01 00 03 9d 17 05 09 10` | 1 record of 6 bytes | Once |
| Stress | `ab 01 00 03 5d 15 05 0d 10` | 3 records of 6 bytes | Once |

The records are health data, so their content is left out. Their times and values are plausible, but
not yet compared with the watch. Activity comes every 15 minutes, with totals that only grow during a
day. The last activity record carries the moment of the request, so the watch adds its current total.

The watch sent by itself:

| What | Message |
| --- | --- |
| Raise to wake was switched off on the watch | `ab 01 00 0b 78 5c 02 71 00 00 00 06 00 16 00 00 00` |
| Raise to wake was switched on again | `ab 01 00 0b b4 9d 02 71 00 01 00 06 00 16 00 00 00` |
| Request `040c/10`. Crest: current weather. This app has no answer to it | `ab 01 00 03 0d 45 04 0c 10` |
| `02f9/00`. Crest: `REALTIME_LOG`. Readable text for its developers, such as whether the watch is worn. It can contain the heart rate | `ab 01 00 33 98 24 02 f9 00`, then text |

**Find phone**: not seen. The user found no such function on the watch with firmware 0.0.8, although
Crest expects it on watches of this type. The app would ring if `0213/00` arrived.

The description of this watch says:

| Field | Content |
| --- | --- |
| Number | `ff ff ff ff`, not the one the app had sent |
| Measurements | `05ff`, `0502` activity, `0503` heart rate, `050b`, `050d` stress, `0505` sleep, `050e` workouts, `0509` blood oxygen. **No heart rate variability** |
| Texts | `LDISCOVERY2026_`, the address, `JL707`, `R1386`, `YM03_R1388_LDISCOVERY2026` |
| 4 bytes | `00 04 00 63` |
| Second radio | The same address |
| Functions, first 40 | 0 to 6, 11, 15, 21, 29 |
| Functions, next 91 | 1, 2, 5, 15, 26, 36, 42, 56, 65. So there is no schedule for stress |

## To confirm on the watch

Start a recording under *Observations* before, and keep it: it shows both directions.

1. Does boAt Crest still work with the watch after pairing it with this app?
2. Compare steps and heart rate with the watch, and copy a night of sleep.
3. Change one setting at a time and look at the watch. Do the time windows of *raise to wake* and *do
   not disturb* have an effect?
4. Open *Clock face*. Does the watch tell a number, and does *Next face* change what it shows?
5. *Copy all and clear the watch* comes last.

On a Wave Sigma 3:

1. Does *Pair* lead to *Logged in*, with the right battery level, firmware version and time?
2. Do *Find watch* and *Clock face* work?
3. Does boAt Crest still work with the watch afterwards?

An entry becomes **Observed** with the raw bytes of request and answer, how they were captured, what
the user did at that moment, and at least two captures that agree.

## Collecting evidence

### With Lunar Companion

Open *Observations* and start recording, connect, and switch on notifications. Add a note right
before each action (press a button, start a heart rate measurement, put the watch on the charger).
Then share the file.

### From the official app

If the watch does not behave as described, a log of what boAt Crest sends shows why. Android can log
this phone's own Bluetooth traffic, without touching Crest or its account:

1. In the developer options, turn on *Bluetooth HCI snoop log* (choose the full or unfiltered log if
   asked), then turn Bluetooth off and on.
2. Use Crest for a **single** action, and write down the time and what you did.
3. Create a bug report in the developer options. The log is inside, usually
   `FS/data/misc/bluetooth/logs/btsnoop_hci.log`.
4. Turn the log off again.

The log contains the traffic of **all** Bluetooth devices in use, and may include message texts,
contacts, health data and pairing keys. A bug report contains much more. Extract only the log, and
never commit either to this repository.
