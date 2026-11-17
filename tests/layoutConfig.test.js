import assert from 'node:assert/strict';
import test from 'node:test';
import {LAYOUTS, ZONES, zoneParts, zoneRect} from '../lib/layouts.js';
import {DEFAULT_LAYOUT_IDS, EXTRA_LAYOUTS, addGridRegion, automaticLayoutCount, defaultLayoutConfig,
    fillGrid, gridSelection, gridZone, layoutCatalog, pickerLayouts, readLayoutConfig, validateGrid, validateLayoutConfig} from '../lib/layoutConfig.js';
import {defaultSettings, TilingController, validateSettings} from '../desktop/core.js';

const custom = {id: 'custom-test', name: 'My workspace', columns: 4, rows: 2,
    regions: [[0, 0, 2, 2], [2, 0, 2, 1], [2, 1, 2, 1]]};

test('customization defaults preserve the exact six layouts on every monitor', () => {
    const before = JSON.stringify({LAYOUTS, ZONES});
    const config = defaultLayoutConfig();
    assert.equal(config.enabled, false);
    config.custom = [custom]; config.selected = [custom.id]; config.mode = 'auto';
    for (const monitor of [{width: 800, height: 1200, inches: 13}, {width: 5120, height: 1440, inches: 49}])
        assert.equal(pickerLayouts(config, monitor), LAYOUTS);
    assert.equal(JSON.stringify({LAYOUTS, ZONES}), before);
    assert.deepEqual(readLayoutConfig('broken JSON'), defaultLayoutConfig());
});

test('selection, ordering, manual caps and per-monitor settings are independent', () => {
    const config = {...defaultLayoutConfig(), enabled: true, custom: [custom],
        selected: [custom.id, 'rows', 'halves'], mode: 'manual', count: 2};
    assert.deepEqual(pickerLayouts(config).map(layout => layout.id), [custom.id, 'rows']);
    config.monitors['DP-1'] = {mode: 'all', count: 1, inches: 0};
    config.monitors['eDP-1'] = {mode: 'manual', count: 1, inches: 16};
    assert.equal(pickerLayouts(config, {id: 'DP-1'}).length, 3);
    assert.equal(pickerLayouts(config, {id: 'eDP-1'}).length, 1);
    assert.equal(pickerLayouts(config, {id: 'unknown'}).length, 2);
    assert.deepEqual(validateLayoutConfig(config), config);
});

test('automatic counts use physical size, usable resolution, portrait orientation and manual inches', () => {
    const config = {...defaultLayoutConfig(), enabled: true, mode: 'auto', selected: layoutCatalog().map(layout => layout.id)};
    const laptop = {id: 'eDP-1', width: 1600, height: 900, inches: 16};
    const external = {id: 'DP-1', width: 2560, height: 1440, inches: 32};
    assert.equal(pickerLayouts(config, laptop).length, 4);
    assert.equal(pickerLayouts(config, external).length, 8);
    assert.equal(automaticLayoutCount({...external, width: 1080, height: 1920}), 6);
    assert.equal(automaticLayoutCount({...external, workArea: {width: 900, height: 1400}}), 4);
    assert.equal(automaticLayoutCount({width: 3840, height: 2160}), 10);
    config.monitors['DP-1'] = {mode: 'inherit', count: 6, inches: 16};
    assert.equal(pickerLayouts(config, external).length, 4);
});

test('grid editor normalizes drag direction, fills cells and rejects invalid partitions', () => {
    assert.deepEqual(gridSelection(4, 3, [3, 2], [1, 0]), [1, 0, 3, 3]);
    assert.deepEqual(gridSelection(4, 3, [-1, -2], [9, 10]), [0, 0, 4, 3]);
    assert.deepEqual(validateGrid(custom).regions, custom.regions);
    assert.throws(() => addGridRegion(custom.regions, [0, 0, 1, 1]), /overlap/);
    assert.throws(() => validateGrid({...custom, regions: [[0, 0, 1, 1]]}), /every/);
    assert.throws(() => validateGrid({...custom, regions: [[0, 0, 5, 1]]}), /inside/);
    assert.throws(() => validateGrid({...custom, regions: [...custom.regions, [0, 0, 1, 1]]}), /overlap/);
    assert.equal(fillGrid(4, 2, [[0, 0, 2, 2]]).length, 5);
    assert.throws(() => fillGrid(12, 12, []), /24/);
});

test('grid zones keep exact boundaries, survive layout deletion and work in the native tiler', () => {
    const zone = gridZone(4, 2, custom.regions[0]);
    assert.deepEqual(zoneParts(zone), [0, 0, 0.5, 1]);
    for (const value of ['grid:0:2:0:0:1:1', 'grid:13:2:0:0:1:1', 'grid:4:2:3:0:2:1', 'grid:4:2:0:0:0:1', '__proto__'])
        assert.equal(zoneParts(value), null);
    const area = {x: -1600, y: 32, width: 1601, height: 901};
    const rectangles = custom.regions.map(region => zoneRect(area, gridZone(4, 2, region)));
    assert.equal(rectangles[0].x + rectangles[0].width, rectangles[1].x);
    assert.equal(rectangles[1].y + rectangles[1].height, rectangles[2].y);
    const controller = new TilingController();
    const window = {id: '1', pid: 1, rect: {x: 0, y: 0, width: 500, height: 400}, resizable: true};
    const plan = controller.plan(window, zone, [area]); controller.commit(plan);
    assert.equal(controller.plan({...window, rect: plan.rect}, 'next-monitor', [area]).zone, zone);
    assert.equal(Object.keys(ZONES).some(key => key.startsWith('grid:')), false);
});

test('all presets partition the screen and configuration rejects corrupt or unsafe inputs', () => {
    assert.equal(DEFAULT_LAYOUT_IDS.length, LAYOUTS.length);
    assert(EXTRA_LAYOUTS.length >= 4);
    for (const layout of layoutCatalog()) {
        const parts = layout.zones.map(zoneParts);
        assert(Math.abs(parts.reduce((total, [, , w, h]) => total + w * h, 0) - 1) < 1e-10);
    }
    assert.throws(() => validateLayoutConfig({...defaultLayoutConfig(), selected: []}));
    assert.throws(() => validateLayoutConfig({...defaultLayoutConfig(), selected: ['missing']}));
    assert.throws(() => validateLayoutConfig({...defaultLayoutConfig(), count: 0}));
    assert.throws(() => validateLayoutConfig({...defaultLayoutConfig(), custom: [{...custom, name: ''}]}));
    assert.throws(() => validateLayoutConfig({...defaultLayoutConfig(), monitors: JSON.parse('{"__proto__":{"mode":"auto","count":6,"inches":32}}')}));
    const oldSettings = defaultSettings(); delete oldSettings.layoutConfig;
    assert.deepEqual(validateSettings(oldSettings).layoutConfig, defaultLayoutConfig());
    assert.throws(() => validateSettings({...defaultSettings(), layoutConfig: {}}));
});
