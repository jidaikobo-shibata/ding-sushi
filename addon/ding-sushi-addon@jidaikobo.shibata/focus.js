// SPDX-License-Identifier: GPL-3.0-or-later

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const SUSHI_ID = 'org.gnome.NautilusPreviewer';
const ACTION = 'sushiPreviewMonitor';

export class PreviewFocus {
    constructor(group, windows) {
        this._group = group;
        this._windows = windows;
        this._monitor = -1;
        this._restoreId = 0;
        this._mapId = global.window_manager.connect_after('map', (_manager, actor) => {
            this._watch(actor.get_meta_window());
        });
        const action = new Gio.SimpleAction({
            name: ACTION,
            parameter_type: new GLib.VariantType('i'),
        });
        action.connect('activate', (_action, target) => this._arm(target.deep_unpack()));
        group.add_action(action);
    }

    destroy() {
        this._arm(-1);
        global.window_manager.disconnect(this._mapId);
        this._group.remove_action(ACTION);
    }

    _arm(monitor) {
        if (this._restoreId) {
            GLib.source_remove(this._restoreId);
            this._restoreId = 0;
        }
        if (this._window) {
            this._window.disconnect(this._unmanagingId);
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
            const restore = source?.located_on_workspace(workspace) &&
                (window.has_focus() || source.has_focus());
            this._arm(-1);
            if (restore) {
                // Stock DING queues its ordinary focus policy at PRIORITY_LOW.
                this._restoreId = GLib.idle_add(GLib.PRIORITY_LOW + 1, () => {
                    this._restoreId = 0;
                    if (global.workspace_manager.get_active_workspace() === workspace &&
                        this._windows().includes(source) && !Main.overview.visible) {
                        Main.activateWindow(source);
                    }
                    return GLib.SOURCE_REMOVE;
                });
            }
        });
    }
}
