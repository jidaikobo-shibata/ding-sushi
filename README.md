# DING Sushi Preview

On Ubuntu 26.04 LTS, the bundled Desktop Icons NG (DING) still uses the
older Sushi D-Bus interface, so pressing Space on a desktop file does
not open a preview with Sushi 50. [Ubuntu bug #2172553](https://bugs.launchpad.net/bugs/2172553)

This extension restores desktop previews. Press **Space** to open or
close a preview, and use the **arrow keys**
to preview a nearby desktop file. Closing the preview returns keyboard
focus to the desktop.

## Requirements

- Ubuntu 26.04 LTS with GNOME Shell 50 on Wayland
- Ubuntu's GTK 3 version of Desktop Icons NG (`ding@rastersoft.com`), enabled
- Sushi 50 (Ubuntu package `gnome-sushi`)

## How it works

The add-on uses the installed DING code. It temporarily replaces DING's
launcher and falls back to the original launcher if the add-on cannot start.

## License

[GPL-3.0-or-later](LICENSE)
