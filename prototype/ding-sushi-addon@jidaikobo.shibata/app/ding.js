#!/usr/bin/gjs
// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';

imports.gi.versions.Gtk = '3.0';
imports.gi.versions.Gdk = '3.0';

const stockApp = '/usr/share/gnome-shell/extensions/ding@rastersoft.com/app';
const pathOption = ARGV.indexOf('-P');
if (pathOption < 0 || pathOption + 1 >= ARGV.length) {
    throw new Error('Missing DING code path');
}
ARGV[pathOption + 1] = stockApp;
imports.searchPath.unshift(stockApp);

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
        dbus.RemoteFileOperations.ShowFileRemote = function (uri, _xid, closeIfShown, callback) {
            const proxy = this.gnomeNautilusPreviewManager.proxy;
            if (!proxy) {
                this._sendNoProxyError(callback);
                return;
            }
            proxy.ShowFileRemote(uri, '', closeIfShown, '', (result, error) => {
                if (error) {
                    console.error(error, 'Error previewing file');
                }
                callback?.(result, error);
            });
        };
        return manager;
    };
}

void imports.ding;
