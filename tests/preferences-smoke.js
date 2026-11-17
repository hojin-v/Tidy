import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';
import {_} from '../lib/i18n.js';
const {populatePreferences, captureShortcut} = await import('../lib/preferences.js');
Adw.init();
Gtk.init();
const settings = new Gio.Settings({schema_id: 'org.gnome.shell.extensions.winubun'});
const window = new Adw.PreferencesWindow();
const {layoutPreferences} = populatePreferences(window, settings);

function assert(condition, message) {
    if (!condition)
        throw new Error(message);
    print(`PASS: ${message}`);
}

const mods = Gdk.ModifierType.SUPER_MASK | Gdk.ModifierType.ALT_MASK;
assert(window.title === (GLib.getenv('LANGUAGE') === 'ko' ? 'Tidy 설정' : 'Tidy Settings'),
    'settings window title follows the selected locale');
assert(!settings.get_boolean('snap-assist'), 'GTK preferences use optional assist default');
let capture = captureShortcut(window, settings, 'snap-left', 'Left half / left monitor');
capture.controller.emit('key-pressed', Gdk.KEY_a, 0, 0);
assert(capture.message.label === _('Include both Super and Alt in the shortcut.'), 'plain key is rejected in the selected language');
capture.controller.emit('key-pressed', Gdk.KEY_k, 0, mods);
assert(capture.message.label === _('Already used for “{action}”. Clear that shortcut first.', {action: _('Bottom-right quarter')}),
    'duplicate shortcut and its action name use the selected language');
capture.controller.emit('key-pressed', Gdk.KEY_Escape, 0, 0);
assert(settings.get_strv('snap-left')[0] === '<Super><Alt>Left', 'Escape keeps existing shortcut');
capture = captureShortcut(window, settings, 'snap-left', 'Left half / left monitor');
capture.controller.emit('key-pressed', Gdk.KEY_b, 0, mods);
const [valid, key, mask] = Gtk.accelerator_parse(settings.get_strv('snap-left')[0]);
assert(valid && key === Gdk.KEY_b && mask === mods, 'custom key combination is persisted');
capture = captureShortcut(window, settings, 'snap-left', 'Left half / left monitor');
capture.controller.emit('key-pressed', Gdk.KEY_BackSpace, 0, 0);
assert(settings.get_strv('snap-left').length === 0, 'Backspace disables shortcut');
assert(!JSON.parse(settings.get_string('layout-customization')).enabled,
    'layout customization defaults off without changing the original picker');
layoutPreferences.enabled.active = true;
layoutPreferences.mode.selected = 1;
layoutPreferences.count.value = 3;
assert(JSON.parse(settings.get_string('layout-customization')).count === 3,
    'GTK controls persist opt-in customization and manual counts');
const editor = layoutPreferences.edit(null);
editor.name.text = 'GTK grid'; editor.columns.value = 4; editor.rows.value = 2;
await new Promise(resolve => GLib.timeout_add_once(GLib.PRIORITY_DEFAULT, 150, resolve));
const width = editor.drawing.get_width(), height = editor.drawing.get_height();
assert(width > 10 && height > 10, 'the GTK grid editor is rendered and allocated');
editor.drag.emit('drag-begin', 1, 1);
editor.drag.emit('drag-update', width / 2 - 3, height - 3);
editor.drag.emit('drag-end', width / 2 - 3, height - 3);
editor.addRegion([2, 0, 2, 1]); editor.addRegion([2, 1, 2, 1]);
editor.addRegion([0, 0, 1, 1]);
assert(editor.regions.length === 3 && editor.message.label === _('Regions cannot overlap.'),
    'GTK grid dragging creates regions and rejects overlaps in the selected language');
editor.save.emit('clicked');
const savedGrid = JSON.parse(settings.get_string('layout-customization'));
assert(savedGrid.custom.length === 1 && savedGrid.custom[0].regions[0].join(',') === '0,0,2,2' &&
    savedGrid.selected.includes(savedGrid.custom[0].id), 'saving the GTK grid persists its geometry and adds it to the picker list');
layoutPreferences.commit(next => { next.enabled = false; });
assert(!JSON.parse(settings.get_string('layout-customization')).enabled &&
    JSON.parse(settings.get_string('layout-customization')).custom.length === 1,
    'turning customization off keeps user layouts for later');
window.close();
window.destroy();
print('TIDY PREFERENCES SMOKE PASSED');
