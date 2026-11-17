import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as Scripting from 'resource:///org/gnome/shell/ui/scripting.js';
import {defaultLayoutConfig, layoutCatalog} from '../lib/layoutConfig.js';
import {LAYOUTS, zoneRect} from '../lib/layouts.js';

export async function testCustomLayouts(extension, window, assert) {
    const settings = extension._settings, palette = extension._palette;
    const previous = settings.get_string('layout-customization');
    const monitor = window.get_monitor();
    const custom = {id: 'custom-shell', name: 'Shell grid', columns: 4, rows: 2,
        regions: [[0, 0, 2, 2], [2, 0, 2, 1], [2, 1, 2, 1]]};
    const config = {...defaultLayoutConfig(), enabled: true, custom: [custom], selected: [custom.id, 'rows', 'halves']};
    const set = async () => { settings.set_string('layout-customization', JSON.stringify(config)); await Scripting.sleep(50); };
    try {
        palette.prepare(monitor, {scale: extension._pickerScale(monitor)});
        const defaultWidth = palette.actor.width;
        await set();
        palette.show(monitor, {scale: extension._pickerScale(monitor)});
        await Scripting.sleep(350);
        assert(palette._cards.cards.length === 3 && palette._targets[0].zone === 'grid:4:2:0:0:2:2',
            'custom picker shows the selected layouts in user order');
        const target = palette._targets[0];
        const [x, y] = target.button.get_transformed_position(), [width, height] = target.button.get_transformed_size();
        assert(palette.hit(x + width / 2, y + height / 2) === target,
            'custom grid regions use actual picker hit testing');
        palette.hide(true);
        extension._place(window, target.zone, monitor, target.zones, {assist: false});
        await Scripting.sleep(350);
        const expected = zoneRect(Main.layoutManager.getWorkAreaForMonitor(monitor), target.zone, settings.get_int('window-gap'));
        assert(['x', 'y', 'width', 'height'].every(key => Math.abs(window.get_frame_rect()[key] - expected[key]) <= 2),
            'choosing a custom grid region tiles the real Wayland window with the configured gap');
        config.mode = 'manual'; config.count = 2; await set();
        palette.prepare(monitor);
        assert(palette._cards.cards.length === 2, 'manual layout count limits the actual picker');
        const id = extension._displayConfig.profileFor(monitor).id;
        config.monitors[id] = {mode: 'manual', count: 1, inches: 24}; await set();
        extension._hoverPalette.prepare(monitor);
        assert(extension._hoverPalette._cards.cards.length === 1,
            'per-monitor count also applies to the maximize-button picker');
        config.mode = 'auto'; config.monitors = {}; config.selected = layoutCatalog(config).map(layout => layout.id); await set();
        palette.prepare(monitor);
        assert(palette._cards.cards.length >= 4 && palette._cards.cards.length <= 12,
            'automatic mode adapts the real picker to its monitor');
        config.enabled = false; config.custom = []; config.selected = defaultLayoutConfig().selected; await set();
        extension._tiler.nextMonitor(window);
        await Scripting.sleep(350);
        assert(extension._tiler._placements.get(window) === target.zone,
            'a window keeps its custom placement across monitor moves after its layout is deleted');
        palette.prepare(monitor, {scale: extension._pickerScale(monitor)});
        assert(palette._cards.cards.length === LAYOUTS.length && palette.actor.width === defaultWidth &&
            palette._cards.cards.every((card, index) => card.layout.name === LAYOUTS[index].name),
            'disabling customization restores the exact original six layouts, order and picker size');
    } finally {
        palette.hide(true); settings.set_string('layout-customization', previous);
        extension._tiler.restore(window); await Scripting.sleep(350);
    }
}
