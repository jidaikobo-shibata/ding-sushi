// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';

imports.gi.versions.Gtk = '3.0';
imports.gi.versions.Gdk = '3.0';
const {Gdk, Gio, GLib, Gtk} = imports.gi;
const System = imports.system;
const directory = GLib.path_get_dirname(System.programPath);
const [, source] = GLib.file_get_contents(`${directory}/../app/sushiPreview.js`);
const subscriptions = new Map();
const calls = [];
const focusTargets = [];
let shutdown;
const {SushiPreview} = new Function('imports',
    imports.byteArray.toString(source) + '\nreturn {SushiPreview};')({
    gi: {
        Gio: {
            DBusSignalFlags: Gio.DBusSignalFlags,
            DBusCallFlags: Gio.DBusCallFlags,
            DBus: {session: {
                call(_service, _path, _interface, _method, target) {
                    focusTargets.push(target.deep_unpack()[0]);
                },
                signal_subscribe(_service, _interface, signal, _path, _arg, _flags, handler) {
                    subscriptions.set(signal, handler);
                    return signal;
                },
                signal_unsubscribe(signal) {
                    subscriptions.delete(signal);
                },
            }},
        },
        GLib,
        Gtk,
    },
    dbusUtils: {
        RemoteFileOperations: {
            ShowFileRemote(uri, close, reply, handle) { calls.push({uri, close, reply, handle}); },
        },
    },
});

function check(condition, message) {
    if (!condition) {
        throw new Error(message);
    }
}

const preview = new SushiPreview({connect(_signal, handler) { shutdown = handler; }},
    (uri, direction) => uri === 'first' && direction === Gtk.DirectionType.RIGHT ? 'second' : null,
    true);

function emit(signal, args) {
    subscriptions.get(signal)(null, null, null, null, null, args);
}

function parentChanged(handle) {
    emit('PropertiesChanged', new GLib.Variant('(sa{sv}as)', [
        'org.gnome.NautilusPreviewer2', {ParentHandle: new GLib.Variant('s', handle)}, [],
    ]));
}

function moveRight() {
    emit('SelectionEvent', new GLib.Variant('(u)', [Gtk.DirectionType.RIGHT]));
}

preview.toggle('first', 1);
check(focusTargets.at(-1) === 1 && !calls[0].close, 'opening arms the source monitor');
check(calls[0].handle.startsWith('wayland:ding-sushi-'), 'Sushi recognizes the Wayland handle type');
calls[0].reply(null, null);
parentChanged(calls[0].handle);
moveRight();
check(calls[1].uri === 'second' && !calls[1].close, 'arrow updates an already open preview');
check(calls[1].handle !== calls[0].handle, 'each update has a distinct handle');
parentChanged(calls[1].handle);
calls[1].reply(null, null);
moveRight();
check(calls.length === 2, 'grid boundary leaves the preview open');

preview.toggle('second', 1);
check(calls[2].close, 'Space on the same file toggles the preview');
emit('PropertiesChanged', new GLib.Variant('(sa{sv}as)', [
    'org.gnome.NautilusPreviewer2', {Visible: new GLib.Variant('b', false)}, [],
]));
calls[2].reply(null, null);
moveRight();
check(calls.length === 3 && focusTargets.length === 1, 'closing leaves focus restoration to the Shell');

preview.toggle('first', 0);
parentChanged(calls[3].handle);
calls[3].reply(null, null);
parentChanged('');
moveRight();
check(calls.length === 4 && focusTargets.at(-1) === -1, 'another caller releases ownership even with an empty handle');

preview.toggle('first', 0);
parentChanged('');
calls[4].reply(null, null);
moveRight();
check(calls.length === 5 && focusTargets.at(-1) === -1,
    'a concurrent foreign update cannot confirm our pending request');

preview.toggle('first', 0);
calls[5].reply(null, new Error('Sushi is unavailable'));
check(focusTargets.at(-1) === -1, 'failed startup clears the focus target');
shutdown();
check(subscriptions.size === 0, 'shutdown removes the subscriptions');
print('PASS: Sushi navigation, asynchronous notifications, and focus ownership');

imports.searchPath.unshift(`${directory}/../app`,
    '/usr/share/gnome-shell/extensions/ding@rastersoft.com/app');
const {DesktopManager} = imports.desktopManager;
const {Selection} = imports.enums;
const {install, movePreviewSelection} = imports.previewBindings;
install();
const manager = Object.create(DesktopManager.prototype);
const makeItem = (uri, y) => ({
    uri,
    isSelected: false,
    isKeyboardSelected: false,
    getCoordinates() { return [0, y]; },
    setSelected() { this.isSelected = true; },
    unsetSelected() { this.isSelected = false; },
    toggleSelected() { this.isSelected = !this.isSelected; },
});
const first = makeItem('first', 0);
const second = makeItem('second', 1);
const third = makeItem('third', 2);
const fourth = makeItem('fourth', 3);
const opened = [];
manager._fileList = [second, third, first, fourth];
manager._popupCounter = 0;
manager._sushiPreview = {toggle(uri) { opened.push(uri); }};
const grid = {_monitor: 0};
const key = symbol => ({
    get_state: () => [true, 0],
    get_keyval: () => [true, symbol],
});
function click(item) {
    manager.selected(item, Selection.ALONE);
    manager.selected(item, Selection.RELEASE);
}
function space() {
    manager.onKeyPress(null, key(Gdk.KEY_space), grid);
}

click(first);
space();
for (let i = 0; i < 3; i++) {
    manager.onKeyRelease(key(Gdk.KEY_Down), grid);
    space();
}
check(opened.join() === 'first,second,third,fourth', 'Space follows the keyboard even when the clicked item remains selected');
check(manager.getCurrentSelection(false).includes(first), 'preview preserves the clicked selection');
click(third);
space();
check(opened.at(-1) === 'third', 'a new click supersedes the previous keyboard position');
print('PASS: Space follows arrow navigation and subsequent clicks');

manager.selected(second, Selection.WITH_SHIFT);
manager.selected(third, Selection.WITH_SHIFT);
check(manager.getCurrentSelection(false).map(item => item.uri).join() === 'second',
    'modifier click removes the active icon and preserves the other selected file');
space();
check(opened.at(-1) === 'second', 'Space skips the deselected file');
manager.onKeyRelease(key(Gdk.KEY_Down), grid);
manager.selected(third, Selection.WITH_SHIFT);
check(manager.getCurrentSelection(false).map(item => item.uri).join() === 'second',
    'modifier click also removes an icon selected only by keyboard');
space();
manager.selected(fourth, Selection.RIGHT_BUTTON);
check(manager.getCurrentSelection(false).map(item => item.uri).join() === 'fourth',
    'replacing the selection by right-click drops the previous keyboard target');
print('PASS: pointer deselection keeps the action targets in sync');

click(first);
const next = movePreviewSelection(manager, 'first', Gtk.DirectionType.DOWN);
check(next === 'second' && manager._lastSelected === second &&
    manager.getCurrentSelection(false).map(item => item.uri).join() === 'second',
    'Sushi navigation moves the DING selection to the previewed item');
print('PASS: Sushi arrows update the current DING selection');
