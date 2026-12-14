#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
set -euo pipefail

root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)
out=$(cd -- "${1:-.}" && pwd -P)
stage=$(mktemp -d)
trap 'rm -r -- "$stage"' EXIT

# Only package the listed files. Recreate the combined launcher from the
# staged copy so packaging never follows the working-tree symlink.
sources=(metadata.json extension.js focus.js LICENSE
    app/ding.js app/previewBindings.js app/sushiPreview.js)
for source in "${sources[@]}"; do
    file="$root/$source"
    if [[ ! -f "$file" || "$(realpath -e -- "$file")" != "$file" ]]; then
        printf 'Expected a regular source file inside the checkout: %s\n' "$source" >&2
        exit 1
    fi
    install -D -m 644 -- "$file" "$stage/$source"
done
chmod 755 "$stage/app/ding.js"
install -D -m 755 -- "$stage/app/ding.js" "$stage/combined/app/ding.js"
gnome-extensions pack --out-dir="$out" \
    --extra-source=focus.js --extra-source=LICENSE \
    --extra-source=app --extra-source=combined "$stage"
