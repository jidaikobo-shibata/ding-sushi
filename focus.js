// SPDX-License-Identifier: GPL-3.0-or-later

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const SUSHI_ID = 'org.gnome.NautilusPreviewer';
const FOCUS_PATH = '/com/rastersoft/dingextension/SushiPreview';
const FOCUS_XML = `<node>
    <interface name="com.rastersoft.dingextension.SushiPreview">
        <method name="SetMonitor">
            <arg type="i" direction="in"/>
        </method>
    </interface>
</node>`;

export class PreviewFocus {
    constructor(connection, childProcess, windows) {
        this._childProcess = childProcess;
        this._windows = windows;
        this._monitor = -1;
        this._unmanagedId = 0;
        this._restoreId = 0;
        this._requestSerial = 0;
        this._appliedSerial = 0;
        this._cancellable = new Gio.Cancellable();
        this._endpoint = Gio.DBusExportedObject.wrapJSObject(FOCUS_XML, {
            SetMonitorAsync: ([monitor], invocation) => this._setMonitor(monitor, invocation),
        });
        this._endpoint.export(connection, FOCUS_PATH);
        this._mapId = global.window_manager.connect_after('map', (_manager, actor) => {
            this._watch(actor.get_meta_window());
        });
    }

    destroy() {
        this._endpoint.unexport();
        this._cancellable.cancel();
        this._arm(-1);
        global.window_manager.disconnect(this._mapId);
    }

    _setMonitor(monitor, invocation) {
        if (monitor < -1 || monitor >= Main.layoutManager.monitors.length) {
            invocation.return_dbus_error('org.freedesktop.DBus.Error.InvalidArgs', 'Invalid monitor');
            return;
        }
        const child = this._childProcess();
        const pid = child?.get_identifier();
        if (!pid) {
            invocation.return_dbus_error('org.freedesktop.DBus.Error.AccessDenied', 'DING is not running');
            return;
        }
        const serial = ++this._requestSerial;
        const connection = invocation.get_connection();
        connection.call('org.freedesktop.DBus', '/org/freedesktop/DBus', 'org.freedesktop.DBus',
            'GetConnectionUnixProcessID', new GLib.Variant('(s)', [invocation.get_sender()]),
            new GLib.VariantType('(u)'), Gio.DBusCallFlags.NONE, 1000, this._cancellable,
            (bus, result) => {
                let senderPid;
                try {
                    [senderPid] = bus.call_finish(result).deep_unpack();
                } catch {
                    invocation.return_dbus_error('org.freedesktop.DBus.Error.AccessDenied', 'Cannot verify caller');
                    return;
                }
                if (this._cancellable.is_cancelled() || child !== this._childProcess() ||
                    String(senderPid) !== pid || child.get_identifier() !== pid) {
                    invocation.return_dbus_error('org.freedesktop.DBus.Error.AccessDenied', 'Caller is not the DING child');
                    return;
                }
                if (serial > this._appliedSerial) {
                    this._appliedSerial = serial;
                    this._arm(monitor);
                }
                invocation.return_value(null);
            });
    }

    _arm(monitor) {
        if (this._restoreId) {
            GLib.source_remove(this._restoreId);
            this._restoreId = 0;
        }
        if (this._window) {
            this._window.disconnect(this._unmanagingId);
            if (this._unmanagedId) {
                this._window.disconnect(this._unmanagedId);
                this._unmanagedId = 0;
            }
            this._window = null;
        }
        this._monitor = monitor;
        if (monitor >= 0) {
            const workspace = global.workspace_manager.get_active_workspace();
            workspace.list_windows().forEach(window => this._watch(window));
        }
    }

    _watch(window) {
        if (this._monitor < 0 || this._window ||
            (window.get_gtk_application_id() !== SUSHI_ID && window.get_wm_class() !== SUSHI_ID)) {
            return;
        }
        this._window = window;
        this._unmanagingId = window.connect('unmanaging', () => {
            const workspace = global.workspace_manager.get_active_workspace();
            const source = this._windows().find(candidate =>
                candidate.customJS_ding?.keepAtBottom && candidate.get_monitor() === this._monitor);
            if (!source?.located_on_workspace(workspace) ||
                (!window.has_focus() && !source.has_focus())) {
                this._arm(-1);
                return;
            }
            this._unmanagedId = window.connect_after('unmanaged', () => {
                this._arm(-1);
                // Mutter has picked its default focus window by this point.
                const fallback = global.display.get_focus_window();
                // Stock DING queues its ordinary focus policy at PRIORITY_LOW.
                this._restoreId = GLib.idle_add(GLib.PRIORITY_LOW + 1, () => {
                    this._restoreId = 0;
                    if (global.workspace_manager.get_active_workspace() === workspace &&
                        global.display.get_focus_window() === fallback &&
                        source.located_on_workspace(workspace) &&
                        this._windows().includes(source) && !Main.overview.visible) {
                        Main.activateWindow(source);
                    }
                    return GLib.SOURCE_REMOVE;
                });
            });
        });
    }
}
