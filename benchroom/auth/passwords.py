"""Password hashing with scrypt.

A faithful port of ``src/lib/auth/password.ts``.

Format: ``scrypt$N$r$p$salt$hash`` — every binary part base64url encoded with no
padding, exactly as Node's ``Buffer.toString("base64url")`` emits it, so hashes
produced by either runtime verify against the other.

``hashlib.scrypt`` (OpenSSL/CPython) is used when available. It is missing on
builds linked against LibreSSL (e.g. the Apple Command Line Tools Python), so a
byte-for-byte compatible pure-Python fallback (RFC 7914) is provided. Both
paths derive the same key for the same parameters, keeping the on-disk/hash
format identical.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import re
import secrets
import struct
import unicodedata

N = 16384  # CPU/memory cost
R = 8  # block size
P = 1  # parallelisation
KEYLEN = 64

_MASK32 = 0xFFFFFFFF


def _b64url_encode(data: bytes) -> str:
    """Node-compatible base64url: URL-safe alphabet, no padding."""
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(value: str) -> bytes:
    padding = "=" * (-len(value) % 4)
    return base64.urlsafe_b64decode(value + padding)


# --------------------------------------------------------------------------
# scrypt
# --------------------------------------------------------------------------


def _salsa20_8(b: list[int]) -> list[int]:
    """Salsa20/8 core with the scrypt feed-forward (RFC 7914)."""
    x0, x1, x2, x3, x4, x5, x6, x7, x8, x9, x10, x11, x12, x13, x14, x15 = b
    m = _MASK32

    for _ in range(4):
        t = (x0 + x12) & m
        x4 ^= (t << 7 | t >> 25) & m
        t = (x4 + x0) & m
        x8 ^= (t << 9 | t >> 23) & m
        t = (x8 + x4) & m
        x12 ^= (t << 13 | t >> 19) & m
        t = (x12 + x8) & m
        x0 ^= (t << 18 | t >> 14) & m
        t = (x5 + x1) & m
        x9 ^= (t << 7 | t >> 25) & m
        t = (x9 + x5) & m
        x13 ^= (t << 9 | t >> 23) & m
        t = (x13 + x9) & m
        x1 ^= (t << 13 | t >> 19) & m
        t = (x1 + x13) & m
        x5 ^= (t << 18 | t >> 14) & m
        t = (x10 + x6) & m
        x14 ^= (t << 7 | t >> 25) & m
        t = (x14 + x10) & m
        x2 ^= (t << 9 | t >> 23) & m
        t = (x2 + x14) & m
        x6 ^= (t << 13 | t >> 19) & m
        t = (x6 + x2) & m
        x10 ^= (t << 18 | t >> 14) & m
        t = (x15 + x11) & m
        x3 ^= (t << 7 | t >> 25) & m
        t = (x3 + x15) & m
        x7 ^= (t << 9 | t >> 23) & m
        t = (x7 + x3) & m
        x11 ^= (t << 13 | t >> 19) & m
        t = (x11 + x7) & m
        x15 ^= (t << 18 | t >> 14) & m

        t = (x0 + x3) & m
        x1 ^= (t << 7 | t >> 25) & m
        t = (x1 + x0) & m
        x2 ^= (t << 9 | t >> 23) & m
        t = (x2 + x1) & m
        x3 ^= (t << 13 | t >> 19) & m
        t = (x3 + x2) & m
        x0 ^= (t << 18 | t >> 14) & m
        t = (x5 + x4) & m
        x6 ^= (t << 7 | t >> 25) & m
        t = (x6 + x5) & m
        x7 ^= (t << 9 | t >> 23) & m
        t = (x7 + x6) & m
        x4 ^= (t << 13 | t >> 19) & m
        t = (x4 + x7) & m
        x5 ^= (t << 18 | t >> 14) & m
        t = (x10 + x9) & m
        x11 ^= (t << 7 | t >> 25) & m
        t = (x11 + x10) & m
        x8 ^= (t << 9 | t >> 23) & m
        t = (x8 + x11) & m
        x9 ^= (t << 13 | t >> 19) & m
        t = (x9 + x8) & m
        x10 ^= (t << 18 | t >> 14) & m
        t = (x15 + x14) & m
        x12 ^= (t << 7 | t >> 25) & m
        t = (x12 + x15) & m
        x13 ^= (t << 9 | t >> 23) & m
        t = (x13 + x12) & m
        x14 ^= (t << 13 | t >> 19) & m
        t = (x14 + x13) & m
        x15 ^= (t << 18 | t >> 14) & m

    return [
        (x0 + b[0]) & m,
        (x1 + b[1]) & m,
        (x2 + b[2]) & m,
        (x3 + b[3]) & m,
        (x4 + b[4]) & m,
        (x5 + b[5]) & m,
        (x6 + b[6]) & m,
        (x7 + b[7]) & m,
        (x8 + b[8]) & m,
        (x9 + b[9]) & m,
        (x10 + b[10]) & m,
        (x11 + b[11]) & m,
        (x12 + b[12]) & m,
        (x13 + b[13]) & m,
        (x14 + b[14]) & m,
        (x15 + b[15]) & m,
    ]


def _blockmix(blocks: list[list[int]], r: int) -> list[list[int]]:
    x = blocks[2 * r - 1]
    out: list[list[int]] = []
    for i in range(2 * r):
        xb = blocks[i]
        x = _salsa20_8([a ^ c for a, c in zip(x, xb)])
        out.append(x)
    return out[0::2] + out[1::2]


def _romix(blocks: list[list[int]], n: int, r: int) -> list[list[int]]:
    last = 2 * r - 1
    v: list[list[list[int]] | None] = [None] * n
    x = blocks
    for i in range(n):
        v[i] = x
        x = _blockmix(x, r)
    for _ in range(n):
        lblock = x[last]
        j = (lblock[0] | (lblock[1] << 32)) % n
        vj = v[j]
        assert vj is not None
        x = [[a ^ c for a, c in zip(xk, vjk)] for xk, vjk in zip(x, vj)]
        x = _blockmix(x, r)
    return x


def _scrypt_pure(
    password: bytes, salt: bytes, n: int, r: int, p: int, dklen: int
) -> bytes:
    """RFC 7914 scrypt, byte-compatible with Node's crypto.scryptSync."""
    b = hashlib.pbkdf2_hmac("sha256", password, salt, 1, p * 128 * r)
    block_bytes = 128 * r
    word_count = 32 * r
    out = bytearray()
    for i in range(p):
        chunk = b[i * block_bytes : (i + 1) * block_bytes]
        words = list(struct.unpack(f"<{word_count}I", chunk))
        blocks = [words[k * 16 : (k + 1) * 16] for k in range(2 * r)]
        blocks = _romix(blocks, n, r)
        flat: list[int] = []
        for blk in blocks:
            flat.extend(blk)
        out += struct.pack(f"<{len(flat)}I", *flat)
    return hashlib.pbkdf2_hmac("sha256", password, bytes(out), 1, dklen)


def _scrypt(password: bytes, salt: bytes, n: int, r: int, p: int, dklen: int) -> bytes:
    if hasattr(hashlib, "scrypt"):
        return hashlib.scrypt(
            password, salt=salt, n=n, r=r, p=p, maxmem=128 * n * r * 2, dklen=dklen
        )
    return _scrypt_pure(password, salt, n, r, p, dklen)


# --------------------------------------------------------------------------
# Public API
# --------------------------------------------------------------------------


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    normalised = unicodedata.normalize("NFKC", password).encode("utf-8")
    derived = _scrypt(normalised, salt, N, R, P, KEYLEN)
    return "$".join(
        ["scrypt", str(N), str(R), str(P), _b64url_encode(salt), _b64url_encode(derived)]
    )


def verify_password(password: str, stored: str | None) -> bool:
    if not stored:
        return False
    parts = stored.split("$")
    if len(parts) != 6 or parts[0] != "scrypt":
        return False

    try:
        n = int(parts[1])
        r = int(parts[2])
        p = int(parts[3])
    except ValueError:
        return False

    try:
        salt = _b64url_decode(parts[4])
        expected = _b64url_decode(parts[5])
    except ValueError:  # binascii.Error is a ValueError subclass
        return False

    try:
        derived = _scrypt(
            unicodedata.normalize("NFKC", password).encode("utf-8"),
            salt,
            n,
            r,
            p,
            len(expected),
        )
    except (ValueError, MemoryError):
        return False

    return len(derived) == len(expected) and hmac.compare_digest(derived, expected)


def check_password_strength(password: str) -> tuple[bool, list[str]]:
    problems: list[str] = []
    if len(password) < 8:
        problems.append("Use at least 8 characters.")
    if not re.search(r"[a-zA-Z]", password):
        problems.append("Include at least one letter.")
    if not re.search(r"[0-9]", password):
        problems.append("Include at least one number.")
    if len(password) > 200:
        problems.append("Passwords must be under 200 characters.")
    return len(problems) == 0, problems


def safe_equal(a: str, b: str) -> bool:
    """Constant-time comparison for opaque tokens."""
    ab = a.encode("utf-8")
    bb = b.encode("utf-8")
    if len(ab) != len(bb):
        return False
    return hmac.compare_digest(ab, bb)
