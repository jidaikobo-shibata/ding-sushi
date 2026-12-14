// SPDX-License-Identifier: GPL-3.0-or-later
/* exported SushiPreview */
'use strict';

const {Gio, GLib, Gtk} = imports.gi;
const DBusUtils = imports.dbusUtils;

const service = 'org.gnome.NautilusPreviewer';
const path = '/org/gnome/NautilusPreviewer';
const interfaceName = 'org.gnome.NautilusPreviewer2';
const directions = [Gtk.DirectionType.LEFT, Gtk.DirectionType.RIGHT,
    Gtk.DirectionType.UP, Gtk.DirectionType.DOWN];

var SushiPreview = class {
    constructor(app, selectNeighbor, restoreFocus, usingX11 = false) {
        this._selectNeighbor = selectNeighbor;
        this._restoreFocus = restoreFocus;
        this._handlePrefix = usingX11 ? 'ding-sushi:' : 'wayland:ding-sushi-';
        this._uri = null;
        this._request = null;

        const bus = Gio.DBus.session;
        const signals = [
            bus.signal_subscribe(service, interfaceName, 'SelectionEvent', path, null,
                Gio.DBusSignalFlags.NONE, (_bus, _sender, _path, _iface, _name, parameters) => {
                    const [direction] = parameters.deep_unpack();
                    this._move(direction);
                }),
            bus.signal_subscribe(service, 'org.freedesktop.DBus.Properties', 'PropertiesChanged',
                path, interfaceName, Gio.DBusSignalFlags.NONE,
                (_bus, _sender, _path, _iface, _name, parameters) => {
                    const [, changes] = parameters.deep_unpack();
                    this._propertiesChanged(changes);
                }),
            bus.signal_subscribe('org.freedesktop.DBus', 'org.freedesktop.DBus', 'NameOwnerChanged',
                '/org/freedesktop/DBus', service, Gio.DBusSignalFlags.NONE,
                (_bus, _sender, _path, _iface, _name, parameters) => {
                    const [, oldOwner] = parameters.deep_unpack();
                    if (oldOwner && this._uri !== null) {
                        this._forget(true);
                    }
                }),
        ];
        app.connect('shutdown', () => {
            this._forget(true);
            for (const id of signals) {
                bus.signal_unsubscribe(id);
            }
        });
    }

    toggle(uri, monitorIndex) {
        if (this._request) {
            return;
        }
        const closeIfShown = this._uri === uri;
        if (this._uri === null && this._restoreFocus) {
            this._setFocusTarget(monitorIndex);
        }
        this._show(uri, closeIfShown);
    }

    _move(direction) {
        if (this._uri === null || this._request || !directions.includes(direction)) {
            return;
        }
        const uri = this._selectNeighbor(this._uri, direction);
        if (uri && uri !== this._uri) {
            this._show(uri, false);
        }
    }

    _show(uri, closeIfShown) {
        // Sushi 50 recognizes the wayland: prefix and echoes ParentHandle.
        // Mutter leaves the preview unparented for an unexported handle. The
        // unique value identifies our update even when Sushi batches notifications.
        const request = {
            handle: this._handlePrefix + GLib.uuid_string_random(),
            replied: false,
            parentChanged: false,
            timeoutId: 0,
        };
        this._request = request;
        this._uri = uri;
        request.timeoutId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 3, () => {
            request.timeoutId = 0;
            this._forget(true);
            return GLib.SOURCE_REMOVE;
        });
        DBusUtils.RemoteFileOperations.ShowFileRemote(uri, closeIfShown, (_result, error) => {
            if (this._request !== request) {
                return;
            }
            if (error) {
                this._forget(true);
            } else {
                request.replied = true;
                this._completeUpdate(request);
            }
        }, request.handle);
    }

    _propertiesChanged(changes) {
        if (this._uri === null) {
            return;
        }
        if (changes.Visible?.deep_unpack() === false) {
            // The Shell uses the window's unmanaging signal for focus restoration.
            this._forget(false);
        } else if (changes.ParentHandle) {
            if (changes.ParentHandle.deep_unpack() === this._request?.handle) {
                this._request.parentChanged = true;
                this._completeUpdate(this._request);
            } else {
                this._forget(true);
            }
        }
    }

    _completeUpdate(request) {
        // The D-Bus reply and the batched property change can arrive in either order.
        if (request.replied && request.parentChanged) {
            this._clearRequest();
        }
    }

    _clearRequest() {
        if (this._request?.timeoutId) {
            GLib.source_remove(this._request.timeoutId);
        }
        this._request = null;
    }

    _forget(clearFocusTarget) {
        this._uri = null;
        this._clearRequest();
        if (clearFocusTarget && this._restoreFocus) {
            this._setFocusTarget(-1);
        }
    }

    _setFocusTarget(monitorIndex) {
        const control = 'com.rastersoft.dingextension';
        Gio.DBus.session.call(control, '/com/rastersoft/dingextension/SushiPreview',
            `${control}.SushiPreview`, 'SetMonitor', new GLib.Variant('(i)', [monitorIndex]),
            null, Gio.DBusCallFlags.NO_AUTO_START, 1000, null, null);
    }
};
