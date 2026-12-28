import struct
import unittest

from extract_watch_traffic import EPOCH_OFFSET, LogError, extract

WATCH = "DA:00:00:00:00:01"
OTHER = "DA:00:00:00:00:02"


def log(*packets):
    data = b"btsnoop\0" + struct.pack(">II", 1, 1002)
    for received, packet, *cut in packets:
        original = len(packet) + (cut[0] if cut else 0)
        data += struct.pack(">IIIIQ", original, len(packet), received, 0, EPOCH_OFFSET + 5_000)
        data += packet
    return data


def connected(connection, address, subevent=0x01):
    peer = bytes.fromhex(address.replace(":", ""))[::-1]
    body = struct.pack("<BBHBB", subevent, 0, connection, 0, 1) + peer + bytes(7)
    return True, bytes([4, 0x3E, len(body)]) + body


def disconnected(connection):
    return True, struct.pack("<BBBBHB", 4, 0x05, 4, 0, connection, 0x13)


def acl(connection, payload, received=False, boundary=0):
    return received, struct.pack("<BHH", 2, connection | boundary << 12, len(payload)) + payload


def att(opcode, handle, value):
    body = struct.pack("<BH", opcode, handle) + value
    return struct.pack("<HH", len(body), 4) + body


class ExtractTest(unittest.TestCase):
    def test_keeps_only_the_watch(self):
        found, _ = extract(
            log(
                connected(1, OTHER),
                connected(2, WATCH, subevent=0x0A),
                acl(1, att(0x52, 34, b"secret")),
                acl(2, att(0x52, 34, b"\x01\x02")),
                acl(2, att(0x1B, 36, b"\x03"), received=True),
                acl(2, struct.pack("<HH", 3, 6) + b"key"),
            ),
            WATCH.lower(),
        )
        self.assertEqual(
            [
                ("phone-to-watch", "WRITE_COMMAND", "6e400002", "01 02"),
                ("watch-to-phone", "NOTIFICATION", "6e400003", "03"),
            ],
            [(v["direction"], v["kind"], v["characteristic"], v["hex"]) for v in found],
        )
        self.assertEqual(5, found[0]["atMs"])

    def test_forgets_a_connection_number_that_is_reused(self):
        found, _ = extract(
            log(connected(1, WATCH), disconnected(1), connected(1, OTHER), acl(1, att(0x52, 34, b"x"))),
            WATCH,
        )
        self.assertEqual([], found)

    def test_joins_fragments(self):
        frame = att(0x12, 34, bytes(range(30)))
        found, _ = extract(
            log(connected(1, WATCH), acl(1, frame[:3]), acl(1, frame[3:20], boundary=1), acl(1, frame[20:], boundary=1)),
            WATCH,
        )
        self.assertEqual([bytes(range(30)).hex(" ")], [v["hex"] for v in found])

    def test_reports_packets_android_cut_short(self):
        received, packet = acl(1, att(0x52, 34, b"abc"))
        found, truncated = extract(log(connected(1, WATCH), (received, packet[:12], 3)), WATCH)
        self.assertEqual(([], 1), (found, truncated))

    def test_tolerates_an_unfinished_log(self):
        data = log(connected(1, WATCH), acl(1, att(0x52, 34, b"abc")), acl(1, att(0x52, 34, b"def")))
        self.assertEqual(1, len(extract(data[:-2], WATCH)[0]))

    def test_rejects_other_files(self):
        with self.assertRaises(LogError):
            extract(b"PK\x03\x04", WATCH)


if __name__ == "__main__":
    unittest.main()
