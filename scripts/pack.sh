#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
set -euo pipefail

root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)
out=$(cd -- "${1:-.}" && pwd -P)
stage=$(mktemp -d)
trap 'rm -r -- "$stage"' EXIT

# Materialize the combined launcher and preserve its executable bit.
cp -aL -- "$root"/{metadata.json,extension.js,focus.js,app,combined,LICENSE} "$stage/"
test -x "$stage/app/ding.js"
test -x "$stage/combined/app/ding.js"
gnome-extensions pack --out-dir="$out" \
    --extra-source=focus.js --extra-source=LICENSE \
    --extra-source=app --extra-source=combined "$stage"
