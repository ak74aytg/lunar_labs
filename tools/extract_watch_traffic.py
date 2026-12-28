#!/usr/bin/env python3
"""Extract one watch's GATT traffic from an Android Bluetooth HCI snoop log.

    python3 tools/extract_watch_traffic.py bugreport.zip AA:BB:CC:DD:EE:FF

Reads a bug report zip or a bare btsnoop file, and writes watch-traffic.jsonl. Everything runs on
this computer. Traffic of other devices, pairing keys and the rest of the bug report are left out.
Needs only Python 3.9 or newer.
"""

import argparse
import json
import re
import struct
import sys
import zipfile
from collections import Counter

# Microseconds between the btsnoop epoch and the Unix epoch.
EPOCH_OFFSET = 0x00DCDDB30F2F8000
H4 = 1002
ATT_CID = 4

ATT_VALUE_OPCODES = {
    0x12: "WRITE_REQUEST",
    0x52: "WRITE_COMMAND",
    0x1B: "NOTIFICATION",
    0x1D: "INDICATION",
}

# Value handles seen on a real watch, see docs/protocol.md. The descriptor follows its value.
KNOWN_HANDLES = {
    0x0003: "2a00",
    0x0006: "ae01",
    0x0008: "ae02",
    0x0009: "ae02 notification switch",
    0x0022: "6e400002",
    0x0024: "6e400003",
    0x0025: "6e400003 notification switch",
    0x0092: "2a37",
    0x0093: "2a37 notification switch",
    0x00C2: "cc01",
    0x00C3: "cc01 notification switch",
}


class LogError(Exception):
    pass


def records(data):
    """Yields (time in Unix ms, received, packet, truncated)."""
    if data[:8] != b"btsnoop\0" or len(data) < 16:
        raise LogError("not a btsnoop file")
    link_type = struct.unpack_from(">I", data, 12)[0]
    if link_type != H4:
        raise LogError(f"unsupported btsnoop link type {link_type}")
    at = 16
    # A log copied while still being written may end in the middle of a record.
    while at + 24 <= len(data):
        original, included, flags, _, stamp = struct.unpack_from(">IIIIQ", data, at)
        at += 24
        if at + included > len(data):
            break
        yield (stamp - EPOCH_OFFSET) // 1000, bool(flags & 1), data[at : at + included], included < original
        at += included


def extract(data, address):
    """Returns the watch's GATT values, and how many of its packets were cut short in the log."""
    wanted = bytes.fromhex(address.replace(":", ""))[::-1]
    connections = set()
    partial = {}
    found = []
    truncated = 0

    for at_ms, received, packet, cut in records(data):
        if packet[:1] == b"\x04":
            follow_connections(packet, wanted, connections, partial)
            continue
        if packet[:1] != b"\x02" or len(packet) < 5:
            continue
        header = struct.unpack_from("<H", packet, 1)[0]
        connection = header & 0x0FFF
        if connection not in connections:
            continue
        key = (connection, received)
        if cut:
            truncated += 1
            partial.pop(key, None)
            continue
        if (header >> 12) & 3 == 1:  # continues the previous fragment
            if key not in partial:
                continue
            partial[key] += packet[5:]
        else:
            partial[key] = packet[5:]
        frame = partial[key]
        if len(frame) < 4:
            continue
        length, channel = struct.unpack_from("<HH", frame)
        if len(frame) < 4 + length:
            continue
        del partial[key]
        att = frame[4 : 4 + length]
        if channel != ATT_CID or len(att) < 3 or att[0] not in ATT_VALUE_OPCODES:
            continue
        handle = struct.unpack_from("<H", att, 1)[0]
        found.append(
            {
                "atMs": at_ms,
                "direction": "watch-to-phone" if received else "phone-to-watch",
                "kind": ATT_VALUE_OPCODES[att[0]],
                "handle": handle,
                "characteristic": KNOWN_HANDLES.get(handle),
                "hex": att[3:].hex(" "),
            }
        )
    return found, truncated


def follow_connections(packet, wanted, connections, partial):
    event = packet[1] if len(packet) > 1 else None
    if event == 0x05 and len(packet) >= 6:  # Disconnection Complete
        ended = struct.unpack_from("<H", packet, 4)[0] & 0x0FFF
        connections.discard(ended)
        partial.pop((ended, True), None)
        partial.pop((ended, False), None)
    # LE Connection Complete, and its two enhanced versions
    elif event == 0x3E and len(packet) >= 15 and packet[3] in (0x01, 0x0A, 0x29) and packet[4] == 0:
        connection = struct.unpack_from("<H", packet, 5)[0] & 0x0FFF
        if packet[9:15] == wanted:
            connections.add(connection)
        else:
            connections.discard(connection)


def load(path):
    """Yields (name, contents) of each snoop log in a file or bug report."""
    if zipfile.is_zipfile(path):
        with zipfile.ZipFile(path) as archive:
            for name in archive.namelist():
                if "btsnoop" in name.lower() and not name.endswith("/"):
                    yield name, archive.read(name)
    else:
        with open(path, "rb") as file:
            yield path, file.read()


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("log", help="bug report zip or btsnoop file")
    parser.add_argument("address", help="address of the watch, as shown by Lunar Companion")
    parser.add_argument("-o", "--output", default="watch-traffic.jsonl")
    args = parser.parse_args()
    if not re.fullmatch(r"([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}", args.address):
        parser.error("the address must look like AA:BB:CC:DD:EE:FF")

    found, truncated, logs = [], 0, 0
    for name, data in load(args.log):
        try:
            values, cut = extract(data, args.address)
        except LogError as error:
            print(f"Skipped {name}: {error}", file=sys.stderr)
            continue
        logs += 1
        found += values
        truncated += cut
    if not logs:
        sys.exit("No Bluetooth snoop log found. Was it turned on before the capture?")
    if truncated:
        print(
            f"Warning: {truncated} packets of the watch were cut short and left out. "
            "Choose the full or unfiltered snoop log and capture again.",
            file=sys.stderr,
        )
    if not found:
        sys.exit(
            "No traffic of this watch found. The log must include the moment the watch connects: "
            "turn Bluetooth off and on after turning the log on."
        )

    # A bug report can hold the same log twice.
    unique = {json.dumps(value): value for value in found}
    ordered = sorted(unique.items(), key=lambda item: item[1]["atMs"])
    with open(args.output, "w", encoding="utf-8") as file:
        file.writelines(line + "\n" for line, _ in ordered)
    print(f"Wrote {len(ordered)} values to {args.output}")
    for (direction, handle, name), count in sorted(
        Counter((v["direction"], v["handle"], v["characteristic"]) for v in unique.values()).items(),
        key=str,
    ):
        print(f"  {count:5}  {direction}  handle {handle}  {name or 'unknown'}")
    print("The values can include message texts, contacts or health data. Look before you share.")


if __name__ == "__main__":
    main()
