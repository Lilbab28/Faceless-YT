#!/usr/bin/env python3
"""
Runs the balance harness against the CURRENT source files.

Config.lua and Format.lua are pure logic with no Roblox service dependencies,
so they can be exercised outside Studio. This script stitches the live sources
together with stubs for the handful of Roblox datatypes Config touches, then
runs the assertions in tests/balance_body.luau.

Regenerating from source on every run is the point: an inlined snapshot goes
stale the moment you tune a number, and a balance test that silently tests old
values is worse than no test at all.
"""
import pathlib
import shutil
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent

STUBS = """--!nocheck
-- Minimal stubs for the Roblox datatypes Config constructs at load time.
Color3 = {
	fromRGB = function(r, g, b) return { r = r, g = g, b = b } end,
	new = function(r, g, b) return { r = r, g = g, b = b } end,
}
Vector3 = { new = function(x, y, z) return { X = x, Y = y, Z = z } end }
Vector3.one = Vector3.new(1, 1, 1)
"""


def find_luau() -> str:
    for candidate in ("luau", "./luau"):
        found = shutil.which(candidate)
        if found:
            return found
    for path in pathlib.Path("/tmp").rglob("luau"):
        if path.is_file():
            return str(path)
    sys.exit(
        "luau binary not found.\n"
        "Get one from https://github.com/luau-lang/luau/releases "
        "(luau-ubuntu.zip / luau-macos.zip) and put it on PATH."
    )


def main() -> int:
    read = lambda rel: (ROOT / rel).read_text()

    harness = "\n".join([
        STUBS,
        "local Format = (function()",
        read("src/shared/Format.lua"),
        "end)()",
        "",
        "local Config = (function()",
        read("src/shared/Config.lua"),
        "end)()",
        "",
        read("tests/balance_body.luau"),
    ])

    generated = ROOT / "tests" / ".generated.luau"
    generated.write_text(harness)

    result = subprocess.run([find_luau(), str(generated)])
    return result.returncode


if __name__ == "__main__":
    sys.exit(main())
