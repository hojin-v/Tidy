import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';
import {zoneParts} from './layouts.js';
import {_} from './i18n.js';
import {DEFAULT_LAYOUT_IDS, addGridRegion, defaultLayoutConfig, fillGrid, gridSelection,
    layoutCatalog, readLayoutConfig, validateGrid, validateLayoutConfig} from './layoutConfig.js';

const modeNames = ['Show all selected layouts', 'Set a count manually', 'Adapt to each monitor'];
const modeIds = ['all', 'manual', 'auto'];
const button = (label, action) => {
    const widget = new Gtk.Button({label: _(label), valign: Gtk.Align.CENTER});
    widget.connect('clicked', action);
    return widget;
};

export function createGridEditor(parent, original, onSave) {
    const dialog = new Gtk.Window({title: _(original ? 'Edit grid layout' : 'Create grid layout'),
        transient_for: parent, modal: true, default_width: 620, default_height: 560});
    const box = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 12,
        margin_top: 20, margin_bottom: 20, margin_start: 20, margin_end: 20});
    dialog.set_child(box);
    const name = new Gtk.Entry({text: original?.name ?? '', placeholder_text: _('Layout name'), max_length: 60});
    box.append(name);
    const dimensions = new Gtk.Box({spacing: 12});
    const spin = value => new Gtk.SpinButton({adjustment: new Gtk.Adjustment({lower: 1, upper: 12,
        step_increment: 1, value}), numeric: true});
    const columns = spin(original?.columns ?? 3);
    const rows = spin(original?.rows ?? 2);
    dimensions.append(new Gtk.Label({label: _('Columns')})); dimensions.append(columns);
    dimensions.append(new Gtk.Label({label: _('Rows')})); dimensions.append(rows);
    box.append(dimensions);
    box.append(new Gtk.Label({label: _('Drag across cells to add a rectangular region. Click a region to remove it.'),
        wrap: true, xalign: 0}));
    const drawing = new Gtk.DrawingArea({content_width: 540, content_height: 270, hexpand: true, vexpand: true});
    box.append(drawing);
    const message = new Gtk.Label({wrap: true, xalign: 0});
    box.append(message);
    let regions = original?.regions.map(region => [...region]) ?? [];
    let selection = null, start = null, dragging = false;
    const history = [];
    const update = next => { history.push(regions); regions = next; message.label = ''; drawing.queue_draw(); };
    const cell = (x, y) => [Math.floor(x / Math.max(1, drawing.get_width()) * columns.value),
        Math.floor(y / Math.max(1, drawing.get_height()) * rows.value)];
    const add = region => {
        try { update(addGridRegion(regions, region)); }
        catch (error) { message.label = _(error.message); }
    };
    drawing.set_draw_func((_widget, cr, width, height) => {
        const cw = width / columns.value, ch = height / rows.value;
        cr.setSourceRGB(0.24, 0.24, 0.27); cr.paint();
        const paint = ([x, y, w, h], index, active = false) => {
            cr.setSourceRGBA(active ? 0.65 : 0.4 + index % 3 * 0.1, active ? 0.75 : 0.44, active ? 0.95 : 0.58, 0.85);
            cr.rectangle(x * cw + 3, y * ch + 3, w * cw - 6, h * ch - 6); cr.fill();
            if (!active) {
                cr.setSourceRGB(1, 1, 1); cr.setFontSize(16);
                cr.moveTo((x + w / 2) * cw - 5, (y + h / 2) * ch + 5); cr.showText(String(index + 1));
            }
        };
        regions.forEach((region, index) => paint(region, index));
        cr.setSourceRGBA(0.85, 0.85, 0.9, 0.35); cr.setLineWidth(1);
        for (let x = 0; x <= columns.value; x++) { cr.moveTo(x * cw, 0); cr.lineTo(x * cw, height); }
        for (let y = 0; y <= rows.value; y++) { cr.moveTo(0, y * ch); cr.lineTo(width, y * ch); }
        cr.stroke();
        if (selection) paint(selection, 0, true);
    });
    const drag = new Gtk.GestureDrag({button: 1});
    drag.connect('drag-begin', (_gesture, x, y) => { start = [x, y]; });
    drag.connect('drag-update', (_gesture, dx, dy) => {
        dragging = true;
        selection = gridSelection(columns.value, rows.value, cell(...start), cell(start[0] + dx, start[1] + dy));
        drawing.queue_draw();
    });
    drag.connect('drag-end', () => { if (dragging && selection) add(selection); selection = null; drawing.queue_draw(); });
    drawing.add_controller(drag);
    const click = new Gtk.GestureClick({button: 1});
    click.connect('pressed', () => { dragging = false; });
    click.connect('released', (_gesture, _presses, x, y) => {
        if (dragging) return;
        const [cx, cy] = cell(x, y);
        const index = regions.findIndex(([rx, ry, w, h]) => cx >= rx && cx < rx + w && cy >= ry && cy < ry + h);
        if (index >= 0) update(regions.filter((_, i) => i !== index));
        else add(gridSelection(columns.value, rows.value, [cx, cy], [cx, cy]));
    });
    drawing.add_controller(click);
    drag.group(click);
    const tools = new Gtk.Box({spacing: 8});
    tools.append(button('Undo', () => { if (history.length) { regions = history.pop(); drawing.queue_draw(); } }));
    tools.append(button('Fill remaining cells', () => {
        try { update(fillGrid(columns.value, rows.value, regions)); }
        catch (error) { message.label = _(error.message); }
    }));
    tools.append(button('Clear grid', () => update([])));
    box.append(tools);
    for (const input of [columns, rows]) input.connect('value-changed', () => {
        regions = []; selection = null; history.length = 0; drawing.queue_draw();
    });
    const actions = new Gtk.Box({spacing: 8, halign: Gtk.Align.END});
    actions.append(button('Cancel', () => dialog.close()));
    const save = button('Save layout', () => {
        try {
            const layout = {id: original?.id ?? `custom-${GLib.uuid_string_random()}`, name: name.text.trim(),
                ...validateGrid({columns: columns.value, rows: rows.value, regions})};
            if (!layout.name) throw new Error('Give each custom layout a name of 1–60 characters.');
            onSave(layout); dialog.close();
        } catch (error) { message.label = _(error.message); }
    });
    save.add_css_class('suggested-action'); actions.append(save); box.append(actions);
    dialog.present();
    return {dialog, drawing, drag, name, columns, rows, save, message, addRegion: add,
        get regions() { return regions; }};
}

export function addLayoutPreferences(window, settings) {
    const page = new Adw.PreferencesPage({title: _('Layout customization'), icon_name: 'view-grid-symbolic'});
    window.add(page);
    const group = new Adw.PreferencesGroup({title: _('Optional layout customization'),
        description: _('Off by default. The original six layouts, order and size remain unchanged until you enable this feature.')});
    page.add(group);
    const enabled = new Adw.SwitchRow({title: _('Customize picker layouts')});
    group.add(enabled);
    const mode = new Adw.ComboRow({title: _('Number of layouts'), model: Gtk.StringList.new(modeNames.map(_))});
    group.add(mode);
    const count = new Adw.SpinRow({title: _('Manual layout count'), adjustment: new Gtk.Adjustment({lower: 1, upper: 24, step_increment: 1})});
    group.add(count);
    const notice = new Adw.ActionRow({title: _('Changes apply immediately'),
        subtitle: _('Limited counts use the layouts at the top of your list. Automatic counts consider inches, usable resolution and orientation.')});
    group.add(notice);
    const list = new Adw.PreferencesGroup({title: _('Visible layouts'), description: _('Choose layouts and use the arrows to change their order.')});
    page.add(list);
    let config = readLayoutConfig(settings.get_string('layout-customization'));
    let syncing = false, widgets = [];
    const monitorControls = [];
    const commit = change => {
        try {
            const next = readLayoutConfig(settings.get_string('layout-customization'));
            change(next);
            settings.set_string('layout-customization', JSON.stringify(validateLayoutConfig(next)));
            notice.subtitle = _('Limited counts use the layouts at the top of your list. Automatic counts consider inches, usable resolution and orientation.');
            return true;
        } catch (error) { notice.subtitle = _(error.message); sync(); return false; }
    };
    const edit = original => createGridEditor(window, original, layout => {
        if (!commit(next => {
        const index = next.custom.findIndex(item => item.id === layout.id);
        if (index >= 0) next.custom[index] = layout;
        else { next.custom.push(layout); next.selected.push(layout.id); }
        })) throw new Error(notice.subtitle);
    });
    const sync = () => {
        syncing = true;
        config = readLayoutConfig(settings.get_string('layout-customization'));
        enabled.active = config.enabled; mode.selected = modeIds.indexOf(config.mode);
        count.value = config.count; count.sensitive = config.mode === 'manual';
        for (const controls of monitorControls) {
            const value = config.monitors[controls.id] ?? {mode: 'inherit', count: 6, inches: 0};
            controls.choice.selected = ['inherit', ...modeIds].indexOf(value.mode);
            controls.amount.value = value.count; controls.amount.sensitive = value.mode === 'manual';
            controls.manualSize.active = value.inches > 0;
            controls.diagonal.value = value.inches || controls.detected;
            controls.diagonal.sensitive = controls.manualSize.active;
        }
        for (const widget of widgets) list.remove(widget);
        widgets = [];
        const catalog = layoutCatalog(config);
        const ordered = [...config.selected.map(id => catalog.find(item => item.id === id)),
            ...catalog.filter(item => !config.selected.includes(item.id))];
        for (const layout of ordered) {
            const row = new Adw.ActionRow({title: _(layout.name), use_markup: false});
            const check = new Gtk.CheckButton({active: config.selected.includes(layout.id), valign: Gtk.Align.CENTER,
                accessible_role: Gtk.AccessibleRole.CHECKBOX});
            row.add_prefix(check); row.activatable_widget = check;
            const preview = new Gtk.DrawingArea({content_width: 76, content_height: 44, valign: Gtk.Align.CENTER});
            preview.set_draw_func((_widget, cr, width, height) => {
                cr.setSourceRGB(0.5, 0.5, 0.55);
                for (const zone of layout.zones) {
                    const [x, y, w, h] = zoneParts(zone);
                    cr.rectangle(x * width + 2, y * height + 2, w * width - 4, h * height - 4); cr.fill();
                }
            });
            row.add_prefix(preview);
            check.connect('toggled', () => {
                if (!syncing) commit(next => { next.selected = check.active ? [...next.selected, layout.id] : next.selected.filter(id => id !== layout.id); });
            });
            for (const [label, delta] of [['Move up', -1], ['Move down', 1]]) {
                const arrow = button(label, () => commit(next => {
                    const index = next.selected.indexOf(layout.id), other = index + delta;
                    if (index >= 0 && other >= 0 && other < next.selected.length)
                        [next.selected[index], next.selected[other]] = [next.selected[other], next.selected[index]];
                }));
                arrow.sensitive = config.selected.includes(layout.id) && config.selected.indexOf(layout.id) + delta >= 0 &&
                    config.selected.indexOf(layout.id) + delta < config.selected.length;
                row.add_suffix(arrow);
            }
            const custom = config.custom.find(item => item.id === layout.id);
            if (custom) {
                row.add_suffix(button('Edit', () => edit(custom)));
                row.add_suffix(button('Delete', () => commit(next => {
                    next.custom = next.custom.filter(item => item.id !== custom.id);
                    next.selected = next.selected.filter(id => id !== custom.id);
                    if (!next.selected.length) next.selected = [...DEFAULT_LAYOUT_IDS];
                })));
            }
            list.add(row); widgets.push(row);
        }
        syncing = false;
    };
    enabled.connect('notify::active', () => { if (!syncing) commit(next => { next.enabled = enabled.active; }); });
    mode.connect('notify::selected', () => { if (!syncing) commit(next => { next.mode = modeIds[mode.selected]; }); });
    count.connect('notify::value', () => { if (!syncing) commit(next => { next.count = count.value; }); });
    const actions = new Adw.PreferencesGroup();
    const add = new Adw.ActionRow({title: _('Create a layout on a grid')});
    add.add_suffix(button('Create layout', () => edit(null))); actions.add(add);
    const reset = new Adw.ActionRow({title: _('Use the original defaults'), subtitle: _('Your custom layouts are kept for later.')});
    reset.add_suffix(button('Restore defaults', () => commit(next => {
        Object.assign(next, defaultLayoutConfig(), {custom: next.custom});
    }))); actions.add(reset); page.add(actions);
    const displays = new Adw.PreferencesGroup({title: _('Per-monitor settings'),
        description: _('Automatic physical size is used when available. You can enter the diagonal in inches or override the count for each monitor.')});
    page.add(displays);
    const monitors = Gdk.Display.get_default()?.get_monitors();
    for (let index = 0; index < (monitors?.get_n_items() ?? 0); index++) {
        const monitor = monitors.get_item(index), rect = monitor.get_geometry();
        const id = monitor.get_connector() || `${rect.x},${rect.y}`;
        const inches = Math.hypot(monitor.get_width_mm(), monitor.get_height_mm()) / 25.4;
        const row = new Adw.ExpanderRow({title: `${id} · ${rect.width} × ${rect.height}`,
            subtitle: inches >= 8 ? `${inches.toFixed(1)}″` : _('Physical size unavailable')});
        const override = config.monitors[id] ?? {mode: 'inherit', count: 6, inches: 0};
        const choice = new Adw.ComboRow({title: _('Number of layouts'),
            model: Gtk.StringList.new(['Use the main setting', ...modeNames].map(_)),
            selected: ['inherit', ...modeIds].indexOf(override.mode)});
        const amount = new Adw.SpinRow({title: _('Manual layout count'),
            adjustment: new Gtk.Adjustment({lower: 1, upper: 24, step_increment: 1, value: override.count}), sensitive: override.mode === 'manual'});
        const manualSize = new Adw.SwitchRow({title: _('Enter monitor size manually'), active: override.inches > 0});
        const diagonal = new Adw.SpinRow({title: _('Monitor diagonal (inches)'), digits: 1,
            adjustment: new Gtk.Adjustment({lower: 8, upper: 100, step_increment: 0.1, value: override.inches || (inches >= 8 ? inches : 24)}),
            sensitive: manualSize.active});
        const write = () => { if (syncing) return; commit(next => {
            next.monitors[id] = {mode: ['inherit', ...modeIds][choice.selected], count: amount.value,
                inches: manualSize.active ? diagonal.value : 0};
            amount.sensitive = choice.selected === 2; diagonal.sensitive = manualSize.active;
        }); };
        choice.connect('notify::selected', write); amount.connect('notify::value', write);
        manualSize.connect('notify::active', write); diagonal.connect('notify::value', write);
        for (const child of [choice, amount, manualSize, diagonal]) row.add_row(child);
        monitorControls.push({id, choice, amount, manualSize, diagonal, detected: inches >= 8 ? inches : 24});
        displays.add(row);
    }
    let signal = settings.connect('changed::layout-customization', sync);
    window.connect('destroy', () => { if (signal) { settings.disconnect(signal); signal = 0; } });
    sync();
    return {page, enabled, mode, count, list, edit, commit};
}
