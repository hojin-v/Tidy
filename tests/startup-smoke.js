// Run only inside the private compositor created by scripts/test-shell.py.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as Scripting from 'resource:///org/gnome/shell/ui/scripting.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

Gio._promisify(Gio.Subprocess.prototype, 'communicate_utf8_async', 'communicate_utf8_finish');
const uuid = 'tidy@hnode';
let process;
const assert = (condition, message) => {
    if (!condition) throw new Error(message);
    print(`PASS: ${message}`);
};

export const METRICS = {};

export function init() {
    Main.layoutManager._startInOverview = false;
    const deadline = GLib.get_monotonic_time() + 10_000_000;
    GLib.timeout_add(GLib.PRIORITY_DEFAULT, 25, () => {
        const record = Main.extensionManager.lookup(uuid);
        if (record?.state !== 3 || record.error)
            return GLib.get_monotonic_time() < deadline ? GLib.SOURCE_CONTINUE : GLib.SOURCE_REMOVE;
        const state = `${GLib.get_user_state_dir()}/winubun`;
        const autostart = `${GLib.get_user_config_dir()}/autostart`;
        GLib.mkdir_with_parents(state, 0o700);
        GLib.mkdir_with_parents(autostart, 0o700);
        GLib.file_set_contents(`${state}/pending-update.json`, JSON.stringify({version: record.metadata.version}));
        GLib.file_set_contents(`${autostart}/winubun-update.desktop`, '[Desktop Entry]\nType=Application\nName=Tidy update\n');
        process = Gio.Subprocess.new(['/usr/bin/python3', record.dir.get_child('scripts/manage.py').get_path(), 'apply-update'],
            Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE);
        print('PASS: login helper starts during the real extension import with ERROR state and no error message');
        return GLib.SOURCE_REMOVE;
    });
}

export async function run() {
    const deadline = GLib.get_monotonic_time() + 10_000_000;
    while (!process && GLib.get_monotonic_time() < deadline)
        await Scripting.sleep(25);
    assert(process, 'startup test observed the temporary import state');
    const [output, errors] = await process.communicate_utf8_async(null, null);
    print(output);
    assert(process.get_successful(), `login activation waits for import to finish (${errors})`);
    await Scripting.sleep(500);
    const record = Main.extensionManager.lookup(uuid);
    const extension = Extension.lookupByUUID(uuid);
    assert(record.state === 1 && record.enabled && !record.error && extension?._tiler && extension._bindings.length === 17,
        'startup leaves the extension active with its window manager and shortcuts initialized');
    assert(!Gio.File.new_for_path(`${GLib.get_user_state_dir()}/winubun/pending-update.json`).query_exists(null) &&
        !Gio.File.new_for_path(`${GLib.get_user_config_dir()}/autostart/winubun-update.desktop`).query_exists(null),
        'successful login activation clears the pending update and one-time autostart');
    print('TIDY STARTUP SMOKE PASSED');
}
