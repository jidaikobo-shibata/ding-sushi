// SPDX-License-Identifier: GPL-3.0-or-later

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import {ExtensionState} from 'resource:///org/gnome/shell/misc/extensionUtils.js';
import {PreviewFocus} from './focus.js';

const DING_UUID = 'ding@rastersoft.com';
const DING_PATH = '/usr/share/gnome-shell/extensions/ding@rastersoft.com';
const RENAME_UUID = 'ding-rename-dialog@jidaikobo.shibata';
const MAX_START_FAILURES = 2;
const STARTUP_TIME = 10 * GLib.USEC_PER_SEC;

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
        if (!this._stateId || (enabled && !this._renameProviderIsActive())) {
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

    _renameProviderIsActive() {
        const extension = Main.extensionManager.lookup(RENAME_UUID);
        const path = GLib.build_filenamev([GLib.get_user_data_dir(), 'gnome-shell', 'extensions', RENAME_UUID]);
        return (extension?.state === ExtensionState.ACTIVE || extension?.state === ExtensionState.ACTIVATING) &&
            extension.path === path;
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
            return addon._launchDesktop(this, launchDesktop);
        };
        this._startFailures = 0;
        this._ding = ding;
        this._launch = launch;
        ding.launchDesktop = launch;
        this._restart(ding);
    }

    _launchDesktop(ding, original) {
        if (this._startFailures >= MAX_START_FAILURES)
            return original.call(ding);

        const bootstrap = this._rename && this._renameProviderIsActive()
            ? GLib.build_filenamev([this.path, 'combined']) : this.path;
        const executable = GLib.build_filenamev([bootstrap, 'app', 'ding.js']);
        if (!GLib.file_test(executable, GLib.FileTest.IS_REGULAR) ||
            !GLib.file_test(executable, GLib.FileTest.IS_EXECUTABLE)) {
            this._useStockLauncher(`missing or non-executable bootstrap: ${executable}`);
            return original.call(ding);
        }

        this._focus?.destroy();
        this._focus = null;
        if (ding.data?.dbusConnection) {
            try {
                this._focus = new PreviewFocus(ding.data.dbusConnection,
                    () => ding.data.currentProcess?.subprocess,
                    () => ding.data.x11Manager?._windowList ?? []);
            } catch (error) {
                this._useStockLauncher(error.message);
                return original.call(ding);
            }
        }
        const startedAt = GLib.get_monotonic_time();
        // DING reads path synchronously when constructing the child arguments.
        Object.defineProperty(ding, 'path', {value: bootstrap, configurable: true});
        try {
            original.call(ding);
        } catch (error) {
            this._useStockLauncher(error.message);
        } finally {
            delete ding.path;
        }
        if (this._startFailures >= MAX_START_FAILURES)
            return original.call(ding);

        const child = ding.data?.currentProcess?.subprocess;
        if (!child) {
            // DING already scheduled a retry after the failed spawn.
            this._recordStartFailure();
            return;
        }

        const wait = new Gio.Cancellable();
        this._launchWait = wait;
        child.wait_async(wait, (process, result) => {
            try {
                process.wait_finish(result);
            } catch (error) {
                if (!wait.is_cancelled())
                    console.warn(`DING Sushi Preview: could not watch the DING process: ${error.message}`);
                return;
            }
            if (this._launchWait !== wait)
                return;
            this._launchWait = null;
            if (GLib.get_monotonic_time() - startedAt < STARTUP_TIME)
                this._recordStartFailure();
            else
                this._startFailures = 0;
        });
    }

    _recordStartFailure() {
        if (++this._startFailures >= MAX_START_FAILURES)
            this._useStockLauncher('repeated DING startup failures');
    }

    _useStockLauncher(reason) {
        this._startFailures = MAX_START_FAILURES;
        this._focus?.destroy();
        this._focus = null;
        console.warn(`DING Sushi Preview: using the standard DING launcher (${reason})`);
    }

    _detach() {
        const ding = this._ding;
        this._launchWait?.cancel();
        this._launchWait = null;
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
        this._launchWait?.cancel();
        this._launchWait = null;
        // DING owns the child and relaunches it through its existing exit handler.
        if (ding.data?.isEnabled) {
            ding.data.currentProcess?.subprocess?.send_signal(15);
        }
    }
}
