# DING Sushi Preview

Adds Sushi file previews to Ubuntu's built-in Desktop Icons NG (DING).
Press **Space** to open or close a preview, and use the **arrow keys**
to preview a nearby desktop file. Closing the preview returns keyboard
focus to the desktop.

## Requirements

- Ubuntu with GNOME Shell 50 on Wayland
- Ubuntu's GTK 3 version of Desktop Icons NG (`ding@rastersoft.com`), enabled
- Sushi 50 (Ubuntu package `gnome-sushi`)

## Installation

From the repository root, build and install the extension bundle:

```sh
bash scripts/pack.sh
gnome-extensions install ding-sushi@jidaikobo.shibata.shell-extension.zip
```

Log out and back in, then enable **DING Sushi Preview** in the Extensions app.

The add-on uses the installed DING code. It temporarily replaces DING's
launcher and falls back to the original launcher if the add-on cannot start.
It can run alongside [DING Rename Dialog](https://github.com/jidaikobo-shibata/ding-rename-dialog).

## License

[GPL-3.0-or-later](LICENSE)
