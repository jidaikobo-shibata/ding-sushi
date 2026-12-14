#!/usr/bin/gjs
// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';

imports.gi.versions.Gtk = '3.0';
imports.gi.versions.Gdk = '3.0';

const {Gio, GLib} = imports.gi;
const stockApp = '/usr/share/gnome-shell/extensions/ding@rastersoft.com/app';
const pathOption = ARGV.indexOf('-P');
if (pathOption < 0 || pathOption + 1 >= ARGV.length) {
    throw new Error('Missing DING code path');
}
const bootstrap = ARGV[pathOption + 1];
const combined = GLib.path_get_basename(GLib.path_get_dirname(bootstrap)) === 'combined';
ARGV[pathOption + 1] = stockApp;
imports.searchPath.unshift(stockApp);

const renameRoot = GLib.build_filenamev([GLib.get_user_data_dir(), 'gnome-shell',
    'extensions', 'ding-rename-dialog@jidaikobo.shibata']);
const renameApp = GLib.build_filenamev([renameRoot, 'app']);
const renameModule = GLib.build_filenamev([renameApp, 'askRenamePopup.js']);

function isDirectFileType(path, type) {
    return Gio.File.new_for_path(path).query_file_type(Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null) === type;
}

if (combined && isDirectFileType(renameRoot, Gio.FileType.DIRECTORY) &&
    isDirectFileType(renameApp, Gio.FileType.DIRECTORY) &&
    isDirectFileType(renameModule, Gio.FileType.REGULAR)) {
    // Match Rename Dialog's own bootstrap, including its guarded shutdown.
    imports.searchPath.unshift(renameApp);
    let requestShutdown;
    try {
        ({requestShutdown} = imports.askRenamePopup);
    } finally {
        imports.searchPath.shift();
    }
    imports.gi.GLibUnix.signal_add(GLib.PRIORITY_DEFAULT, 15, () => {
        requestShutdown(() => {
            const application = imports.gi.Gio.Application.get_default();
            if (application) {
                application.quit();
            } else {
                imports.system.exit(0);
            }
        });
        return GLib.SOURCE_CONTINUE;
    });
}

const {DBusInterfaces} = imports.dbusInterfaces;
const legacyName = 'org.gnome.NautilusPreviewer';
const previewer = 'org.gnome.NautilusPreviewer2';

if (!DBusInterfaces[previewer] && DBusInterfaces[legacyName]?.includes('ParentXid')) {
    // The stock proxy looks up this key; the XML supplies the actual interface.
    DBusInterfaces[legacyName] = `<node>
        <interface name="${previewer}">
            <method name="ShowFile">
                <arg type="s" direction="in"/>
                <arg type="s" direction="in"/>
                <arg type="b" direction="in"/>
                <arg type="s" direction="in"/>
            </method>
        </interface>
    </node>`;

    const dbus = imports.dbusUtils;
    const init = dbus.init;
    dbus.init = function () {
        const manager = init();
        dbus.RemoteFileOperations.ShowFileRemote = function (uri, xidOrClose, closeOrCallback, callbackOrHandle) {
            // Stock DING passes an XID. The shared Sushi controller passes a toggle flag.
            const fromController = typeof xidOrClose === 'boolean';
            const closeIfShown = fromController ? xidOrClose : closeOrCallback;
            const reply = fromController ? closeOrCallback : callbackOrHandle;
            const parentHandle = fromController ? callbackOrHandle : '';
            const proxy = this.gnomeNautilusPreviewManager.proxy;
            if (!proxy) {
                this._sendNoProxyError(reply);
                return;
            }
            proxy.ShowFileRemote(uri, parentHandle, closeIfShown, '', (result, error) => {
                if (error) {
                    console.error(error, 'Error previewing file');
                }
                reply?.(result, error);
            });
        };
        return manager;
    };

    const addonApp = combined ? GLib.build_filenamev([bootstrap, '..', '..', 'app']) : bootstrap;
    imports.searchPath.unshift(addonApp);
    try {
        imports.previewBindings.install();
    } finally {
        imports.searchPath.shift();
    }
}

void imports.ding;
