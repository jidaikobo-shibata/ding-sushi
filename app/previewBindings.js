// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';

const {Gdk, Gtk} = imports.gi;
const {DesktopManager} = imports.desktopManager;
const {Selection} = imports.enums;
const {SushiPreview} = imports.sushiPreview;

const arrowKeys = {
    [Gtk.DirectionType.LEFT]: Gdk.KEY_Left,
    [Gtk.DirectionType.RIGHT]: Gdk.KEY_Right,
    [Gtk.DirectionType.UP]: Gdk.KEY_Up,
    [Gtk.DirectionType.DOWN]: Gdk.KEY_Down,
};

function install() {
    const originalSelected = DesktopManager.prototype.selected;
    DesktopManager.prototype.selected = function (item, action) {
        if (action === Selection.WITH_SHIFT && item.isKeyboardSelected) {
            item.unsetSelected();
            item.isKeyboardSelected = false;
            if (this._lastSelected === item) {
                this._lastSelected = null;
            }
            return;
        }
        const replacesSelection = action === Selection.ALONE ||
            (action === Selection.RIGHT_BUTTON && !item.isSelected);
        originalSelected.call(this, item, action);
        if (replacesSelection) {
            this._setIconAsSelected(item);
            this._lastSelected = item;
        }
    };

    const originalKeyPress = DesktopManager.prototype.onKeyPress;
    DesktopManager.prototype.onKeyPress = function (window, event, grid) {
        const control = event.get_state()[1] & Gdk.ModifierType.CONTROL_MASK;
        if (this._popupCounter !== 0 || event.get_keyval()[1] !== Gdk.KEY_space || control) {
            return originalKeyPress.call(this, window, event, grid);
        }
        const selected = this._getCurrentKeyboardIcon() ?? this.getCurrentSelection(false)?.[0];
        if (!selected) {
            return originalKeyPress.call(this, window, event, grid);
        }
        this._setIconAsSelected(selected);
        this._lastSelected = selected;
        this._sushiPreview ??= new SushiPreview(this.mainApp,
            (uri, direction) => movePreviewSelection(this, uri, direction),
            this._asDesktop && !this.using_X11, this.using_X11);
        this._sushiPreview.toggle(selected.uri, grid._monitor);
        return true;
    };
}

function movePreviewSelection(manager, uri, direction) {
    const item = manager._fileList.find(candidate => candidate.uri === uri);
    if (!item || manager._popupCounter !== 0) {
        return null;
    }
    manager._setIconAsSelected(item);
    manager.onKeyRelease({
        get_state: () => [true, 0],
        get_keyval: () => [true, arrowKeys[direction]],
    });
    const next = manager._getCurrentKeyboardIcon();
    if (!next || next === item) {
        return null;
    }
    manager.unselectAll();
    next.isKeyboardSelected = true;
    manager._lastSelected = next;
    return next.uri;
}
