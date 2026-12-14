// SPDX-License-Identifier: GPL-3.0-or-later

import GLib from 'gi://GLib';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import {ExtensionState} from 'resource:///org/gnome/shell/misc/extensionUtils.js';
import {PreviewFocus} from './focus.js';

const DING_UUID = 'ding@rastersoft.com';
const DING_PATH = '/usr/share/gnome-shell/extensions/ding@rastersoft.com';

export default class SushiAddon extends Extension {
    enable() {
        this._rename = false;
        this._stateId = Main.extensionManager.connect('extension-state-changed', (_manager, extension) => {
            if (extension.uuid === DING_UUID) {
                this._sync();
            }
        });
        this._sync();
    }

    disable() {
        Main.extensionManager.disconnect(this._stateId);
        this._stateId = null;
        this._detach();
        this._rename = false;
    }

    setRenameDialogEnabled(enabled) {
        if (!this._stateId) {
            return false;
        }
        this._sync();
        if (this._rename !== enabled) {
            this._rename = enabled;
            if (this._ding) {
                this._restart(this._ding);
            }
        }
        return this._ding !== null;
    }

    _sync() {
        const extension = Main.extensionManager.lookup(DING_UUID);
        const ding = extension?.state === ExtensionState.ACTIVE ? extension.stateObj : null;
        if (ding === this._ding) {
            return;
        }
        this._detach();
        if (ding?.path !== DING_PATH || typeof ding.launchDesktop !== 'function' ||
            Object.hasOwn(ding, 'launchDesktop')) {
            return;
        }

        const launchDesktop = ding.launchDesktop;
        const addon = this;
        const launch = function () {
            if (!addon._focus && this.data?.actionGroup) {
                addon._focus = new PreviewFocus(this.data.actionGroup,
                    () => this.data.x11Manager?._windowList ?? []);
            }
            // DING reads path synchronously when constructing the child arguments.
            const bootstrap = addon._rename ? GLib.build_filenamev([addon.path, 'combined']) : addon.path;
            Object.defineProperty(this, 'path', {value: bootstrap, configurable: true});
            try {
                return launchDesktop.call(this);
            } finally {
                delete this.path;
            }
        };
        this._ding = ding;
        this._launch = launch;
        ding.launchDesktop = launch;
        this._restart(ding);
    }

    _detach() {
        const ding = this._ding;
        this._focus?.destroy();
        this._focus = null;
        if (ding && ding.launchDesktop === this._launch) {
            delete ding.launchDesktop;
            this._restart(ding);
        }
        this._ding = null;
        this._launch = null;
    }

    _restart(ding) {
        // DING owns the child and relaunches it through its existing exit handler.
        if (ding.data?.isEnabled) {
            ding.data.currentProcess?.subprocess?.send_signal(15);
        }
    }
}
