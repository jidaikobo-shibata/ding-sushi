/* DING: Desktop Icons New Generation for GNOME Shell
 *
 * Copyright (C) 2019 Sergio Costas (rastersoft@gmail.com)
 * Based on code original (C) Carlos Soriano
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, version 3 of the License.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <http://www.gnu.org/licenses/>.
 */
/* exported AskRenamePopup */
'use strict';
const Atk = imports.gi.Atk;
const Gtk = imports.gi.Gtk;
const Gio = imports.gi.Gio;
const GLib = imports.gi.GLib;
const DBusUtils = imports.dbusUtils;
const DesktopIconsUtil = imports.desktopIconsUtil;
const Gettext = imports.gettext.domain('ding');
const SignalManager = imports.signalManager;

const _ = Gettext.gettext;

var AskRenamePopup = class extends SignalManager.SignalManager {
    constructor(extensionManager, fileItem, allowReturnOnSameName, closeCB) {
        super();
        this._extensionManager = extensionManager;
        this._closeCB = closeCB;
        this._allowReturnOnSameName = allowReturnOnSameName;
        this._desktopPath = GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_DESKTOP);
        this._fileItem = fileItem;
        // Two trailing spaces use DING's existing Wayland dialog handling:
        // keep above desktop/application windows and hide from the window list.
        // Do not parent this window to the always-lowered desktop window.
        this._window = new Gtk.Dialog({
            title: _('Rename') + '  ',
            application: extensionManager.mainApp,
            resizable: false,
            window_position: Gtk.WindowPosition.CENTER,
        });
        let contentBox = new Gtk.Grid({
            row_spacing: 6,
            column_spacing: 6,
            margin: 10,
        });
        this._window.get_content_area().add(contentBox);
        let label = new Gtk.Label({
            label: fileItem.isDirectory ? _('Folder name') : _('File name'),
            justify: Gtk.Justification.LEFT,
            halign: Gtk.Align.START,
        });
        contentBox.attach(label, 0, 0, 2, 1);
        this._textArea = new Gtk.Entry();
        this._textArea.text = fileItem.fileName;
        this._textArea.get_accessible().add_relationship(Atk.RelationType.LABELLED_BY, label.get_accessible());
        contentBox.attach(this._textArea, 0, 1, 1, 1);
        this._window.add_button(_('Cancel'), Gtk.ResponseType.CANCEL);
        this._button = this._window.add_button(
            allowReturnOnSameName ? _('OK') : _('Rename'), Gtk.ResponseType.OK);
        this.connectSignal(this._window, 'response', (_window, response) => {
            if (response === Gtk.ResponseType.OK) {
                this._do_rename();
            } else {
                this.closeWindow();
            }
        });
        this.connectSignal(this._textArea, 'changed', this._validate.bind(this));
        this.connectSignal(this._textArea, 'activate', this._do_rename.bind(this));
        this.connectSignal(this._window, 'delete-event', () => {
            this.closeWindow();
            return true;
        });
        this.connectSignal(this._window, 'destroy', this._cleanAll.bind(this));
        this._extensionManager.showPopup();
        this._window.set_default_response(Gtk.ResponseType.OK);
        this._button.get_style_context().add_class('suggested-action');
        this._validate();
        this._window.show_all();
        this._window.present();
        this._textArea.grab_focus_without_selecting();
        this._textArea.select_region(0, DesktopIconsUtil.getFileExtensionOffset(fileItem.fileName, {'isDirectory': fileItem.isDirectory}).offset);
    }

    _cleanAll() {
        this._closed = true;
        this.disconnectAllSignals();
        this._extensionManager.hidePopup();
        this._closeCB();
    }

    updateFileItem(fileItem) {
        if (this._closed) {
            return;
        }
        this._fileItem = fileItem;
        // Refreshing icons must not discard the text, selection or dialog.
        this._validate();
    }

    _validate() {
        let text = this._textArea.text;
        let finalPath = `${this._desktopPath}/${text}`;
        let finalFile = Gio.File.new_for_commandline_arg(finalPath);
        if (!this._fileItem || (text == '') || (text.indexOf('/') !== -1) ||
           ((text == this._fileItem.fileName) && !this._allowReturnOnSameName) ||
           (finalFile.query_exists(null) && (text !== this._fileItem.fileName))) {
            this._button.sensitive = false;
        } else {
            this._button.sensitive = true;
        }
    }

    _do_rename() {
        if (!this._button.sensitive) {
            return;
        }
        const fileItem = this._fileItem;
        const name = this._textArea.text;
        this.closeWindow();
        if (fileItem.fileName !== name) {
            DBusUtils.RemoteFileOperations.RenameURIRemote(fileItem.file.get_uri(), name);
        }
    }

    closeWindow() {
        if (this._closed) {
            return;
        }
        this._closed = true;
        this._window.destroy();
    }
};
