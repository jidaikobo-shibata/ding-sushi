#!/usr/bin/env bash
set -euo pipefail
base=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
uuid=ding-sushi@jidaikobo.shibata
official=ding@rastersoft.com
target="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/$uuid"
case "${1:-status}" in
  status)
    printf 'Official package: '
    dpkg-query -W -f='${Version}\n' gnome-shell-extension-desktop-icons-ng
    printf 'Patch base: '
    cat "$base/base-version.txt"
    gnome-extensions info "$official" || true
    gnome-extensions info "$uuid" || true
    ;;
  install)
    echo 'This repository is already the installed extension.'
    ;;
  local)
    gnome-extensions info "$uuid" >/dev/null || {
      echo 'Local extension not discovered; log out/in first.' >&2; exit 1;
    }
    gnome-extensions disable "$official"
    if ! gnome-extensions enable "$uuid"; then
      gnome-extensions enable "$official"
      exit 1
    fi
    ;;
  official)
    gnome-extensions disable "$uuid"
    gnome-extensions enable "$official"
    ;;
  *) echo 'Usage: switch.sh [status|install|local|official]' >&2; exit 2 ;;
esac
