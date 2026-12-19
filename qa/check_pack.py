"""Read the browser download with the independent Python ZIP implementation."""
import hashlib
import json
import struct
import sys
from zipfile import ZipFile

formats = [("square", 1080, 1080), ("story", 1080, 1920), ("wide", 1920, 1080)]
expected = json.loads(sys.argv[2])
with ZipFile(sys.argv[1]) as archive:
    assert archive.testzip() is None
    assert not archive.comment
    assert len(archive.infolist()) == len(expected)
    for entry, (index, digest) in zip(archive.infolist(), expected):
        label, w, h = formats[index]
        assert entry.filename == f"{label}-{w}x{h}.png"
        assert not entry.extra and not entry.comment
        data = archive.read(entry)
        assert data[:8] == b"\x89PNG\r\n\x1a\n"
        assert struct.unpack(">II", data[16:24]) == (w, h)
        assert hashlib.sha256(data).hexdigest() == digest
