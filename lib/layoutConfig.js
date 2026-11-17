import {LAYOUTS} from './layouts.js';

export const DEFAULT_LAYOUT_IDS = ['halves', 'wide', 'focus', 'thirds', 'wide-center', 'quarters'];
export const MAX_LAYOUTS = 24;
const modes = ['all', 'manual', 'auto'];
const integer = (value, low, high) => Number.isInteger(value) && value >= low && value <= high;
export const gridZone = (columns, rows, [x, y, width, height]) => `grid:${columns}:${rows}:${x}:${y}:${width}:${height}`;
const uniform = (columns, rows) => Array.from({length: columns * rows}, (_, index) =>
    gridZone(columns, rows, [index % columns, Math.floor(index / columns), 1, 1]));
export const EXTRA_LAYOUTS = [
    {id: 'rows', name: 'Top and bottom', zones: ['top', 'bottom']},
    {id: 'mirror-focus', name: 'Focus on right', zones: ['top-left', 'bottom-left', 'right']},
    {id: 'four-columns', name: 'Four columns', zones: uniform(4, 1)},
    {id: 'six-grid', name: 'Six regions', zones: uniform(3, 2)},
    {id: 'eight-grid', name: 'Eight regions', zones: uniform(4, 2)},
    {id: 'three-rows', name: 'Three rows', zones: uniform(1, 3)},
];

export function defaultLayoutConfig() {
    return {enabled: false, mode: 'all', count: 6, selected: [...DEFAULT_LAYOUT_IDS], custom: [], monitors: {}};
}

export function validateGrid(layout) {
    if (!layout || !integer(layout.columns, 1, 12) || !integer(layout.rows, 1, 12) ||
        !Array.isArray(layout.regions) || layout.regions.length < 1 || layout.regions.length > 24)
        throw new Error('Use a grid of 1–12 rows and columns with 1–24 regions.');
    const occupied = new Set();
    for (const region of layout.regions) {
        if (!Array.isArray(region) || region.length !== 4 || !region.every(Number.isInteger))
            throw new Error('Each region must be a rectangle on the grid.');
        const [x, y, width, height] = region;
        if (x < 0 || y < 0 || width < 1 || height < 1 || x + width > layout.columns || y + height > layout.rows)
            throw new Error('Regions must stay inside the grid.');
        for (let row = y; row < y + height; row++) {
            for (let column = x; column < x + width; column++) {
                const key = row * layout.columns + column;
                if (occupied.has(key)) throw new Error('Regions cannot overlap.');
                occupied.add(key);
            }
        }
    }
    if (occupied.size !== layout.columns * layout.rows)
        throw new Error('Fill every grid cell before saving.');
    return {columns: layout.columns, rows: layout.rows, regions: layout.regions.map(region => [...region])};
}

export function gridSelection(columns, rows, start, end) {
    const clamp = (value, high) => Math.max(0, Math.min(high - 1, Math.floor(value)));
    const [ax, ay] = [clamp(start[0], columns), clamp(start[1], rows)];
    const [bx, by] = [clamp(end[0], columns), clamp(end[1], rows)];
    return [Math.min(ax, bx), Math.min(ay, by), Math.abs(ax - bx) + 1, Math.abs(ay - by) + 1];
}

export function addGridRegion(regions, region) {
    const [x, y, width, height] = region;
    if (regions.some(([ox, oy, ow, oh]) => x < ox + ow && x + width > ox && y < oy + oh && y + height > oy))
        throw new Error('Regions cannot overlap.');
    if (regions.length >= 24) throw new Error('A layout can have at most 24 regions.');
    return [...regions, [...region]];
}

export function fillGrid(columns, rows, regions) {
    const result = regions.map(region => [...region]);
    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < columns; x++) {
            if (!result.some(([ox, oy, width, height]) => x >= ox && x < ox + width && y >= oy && y < oy + height))
                result.push([x, y, 1, 1]);
        }
    }
    if (result.length > 24) throw new Error('A layout can have at most 24 regions.');
    return result;
}

export function layoutCatalog(config = defaultLayoutConfig()) {
    return [...LAYOUTS.map((layout, index) => ({...layout, id: DEFAULT_LAYOUT_IDS[index]})), ...EXTRA_LAYOUTS,
        ...config.custom.map(layout => ({id: layout.id, name: layout.name,
            zones: layout.regions.map(region => gridZone(layout.columns, layout.rows, region))}))];
}

export function validateLayoutConfig(value) {
    if (!value || typeof value.enabled !== 'boolean' || !modes.includes(value.mode) || !integer(value.count, 1, MAX_LAYOUTS) ||
        !Array.isArray(value.custom) || value.custom.length > 20 || !Array.isArray(value.selected) ||
        value.selected.length < 1 || value.selected.length > MAX_LAYOUTS ||
        !value.monitors || typeof value.monitors !== 'object' || Array.isArray(value.monitors))
        throw new Error('Invalid layout customization settings.');
    const custom = value.custom.map(layout => {
        if (!layout || typeof layout.id !== 'string' || !/^custom-[a-zA-Z0-9-]{1,60}$/.test(layout.id) ||
            typeof layout.name !== 'string' || !layout.name.trim() || layout.name.length > 60)
            throw new Error('Give each custom layout a name of 1–60 characters.');
        return {id: layout.id, name: layout.name.trim(), ...validateGrid(layout)};
    });
    if (new Set(custom.map(layout => layout.id)).size !== custom.length)
        throw new Error('Custom layout identifiers must be unique.');
    const ids = new Set(layoutCatalog({custom}).map(layout => layout.id));
    if (new Set(value.selected).size !== value.selected.length || !value.selected.every(id => ids.has(id)))
        throw new Error('Choose at least one available layout.');
    const monitors = {};
    if (Object.keys(value.monitors).length > 32) throw new Error('Too many monitor overrides.');
    for (const [id, monitor] of Object.entries(value.monitors)) {
        if (id.length > 200 || ['__proto__', 'prototype', 'constructor'].includes(id) || !monitor ||
            !['inherit', ...modes].includes(monitor.mode) || !integer(monitor.count, 1, MAX_LAYOUTS) ||
            !Number.isFinite(monitor.inches) || (monitor.inches !== 0 && (monitor.inches < 8 || monitor.inches > 100)))
            throw new Error('Invalid monitor layout settings.');
        monitors[id] = {mode: monitor.mode, count: monitor.count, inches: monitor.inches};
    }
    return {enabled: value.enabled, mode: value.mode, count: value.count, selected: [...value.selected], custom, monitors};
}

export function readLayoutConfig(value) {
    try { return validateLayoutConfig(typeof value === 'string' ? JSON.parse(value) : value); }
    catch { return defaultLayoutConfig(); }
}

// This is Tidy's opt-in policy, using physical size and effective workspace.
// It does not change the existing six-layout default on any monitor.
export function automaticLayoutCount(monitor = {}) {
    const width = monitor.workArea?.width ?? monitor.width ?? 1920;
    const height = monitor.workArea?.height ?? monitor.height ?? 1080;
    const inches = monitor.inches;
    let count = inches >= 34 ? 12 : inches >= 27 ? 8 : inches >= 22 ? 6 : inches >= 8 ? 4 :
        width >= 2560 ? 10 : width >= 1600 ? 6 : 4;
    if (width < height) count = Math.min(count, 6);
    if (width < 1000) count = Math.min(count, 4);
    else if (width < 1400) count = Math.min(count, 6);
    return count;
}

export function pickerLayouts(config, monitor = {}) {
    if (!config.enabled) return LAYOUTS;
    const catalog = new Map(layoutCatalog(config).map(layout => [layout.id, layout]));
    const selected = config.selected.map(id => catalog.get(id)).filter(Boolean);
    const override = Object.hasOwn(config.monitors, monitor.id) ? config.monitors[monitor.id] : null;
    const mode = override && override.mode !== 'inherit' ? override.mode : config.mode;
    const profile = {...monitor, inches: override?.inches || monitor.inches};
    const count = mode === 'all' ? selected.length : mode === 'auto' ? automaticLayoutCount(profile) :
        override?.mode === 'manual' ? override.count : config.count;
    return selected.slice(0, count);
}
