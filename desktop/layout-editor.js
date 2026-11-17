import {DEFAULT_LAYOUT_IDS, addGridRegion, defaultLayoutConfig, fillGrid, gridSelection,
    layoutCatalog, readLayoutConfig, validateGrid, validateLayoutConfig} from '../lib/layoutConfig.js';
import {zoneParts} from '../lib/layouts.js';

export function mountLayoutSettings(root, initial, monitors, text, element, labels = {}) {
    let config = readLayoutConfig(initial);
    const section = element('section', '', 'layout-customization');
    root.append(section);
    const labelInput = (parent, title, input) => {
        const label = element('label', title, 'setting'); label.append(input); parent.append(label); return input;
    };
    const select = (labels, values, current, changed) => {
        const node = element('select');
        labels.forEach((label, index) => { const option = element('option', label); option.value = values[index]; node.append(option); });
        node.value = current; node.onchange = () => changed(node.value); return node;
    };
    const number = (value, low, high, changed) => {
        const node = element('input'); node.type = 'number'; node.min = low; node.max = high; node.value = value;
        node.onchange = () => changed(Number(node.value)); return node;
    };
    const modes = ['all', 'manual', 'auto'];
    const names = [text('Show all selected layouts', '선택한 배치 모두 표시'), text('Set a count manually', '개수 직접 지정'),
        text('Adapt to each monitor', '모니터에 맞춰 자동 조절')];
    const render = () => {
        section.replaceChildren();
        section.append(element('h2', text('Optional layout customization', '선택 기능 · 배치 구성')));
        section.append(element('p', text('Off by default. Disabling this restores the original six layouts without deleting your work.',
            '기본값은 끔입니다. 끄면 기존 6개 배치를 그대로 사용하며 만든 배치는 보관합니다.')));
        const enabled = element('input'); enabled.type = 'checkbox'; enabled.checked = config.enabled;
        enabled.dataset.layoutEnabled = '';
        enabled.onchange = () => { config.enabled = enabled.checked; };
        labelInput(section, text('Customize picker layouts', '배치선택기 구성 사용자 지정'), enabled);
        labelInput(section, text('Number of layouts', '표시할 배치 개수'), select(names, modes, config.mode, value => { config.mode = value; render(); }));
        if (config.mode === 'manual')
            labelInput(section, text('Manual layout count', '수동 표시 개수'), number(config.count, 1, 24, value => { config.count = value; }));
        section.append(element('p', text('Limited counts use the top of this list. Automatic counts consider inches, usable resolution and orientation.',
            '개수가 제한되면 목록 위쪽부터 표시합니다. 자동 모드는 인치수와 작업 영역 해상도·방향을 함께 고려합니다.')));
        const catalog = layoutCatalog(config);
        const list = element('div', '', 'layout-list');
        const ordered = [...config.selected.map(id => catalog.find(layout => layout.id === id)),
            ...catalog.filter(layout => !config.selected.includes(layout.id))];
        ordered.forEach(layout => {
            const row = element('div', '', 'setting');
            const label = element('label', labels[layout.name] ?? layout.name);
            const check = element('input'); check.type = 'checkbox'; check.checked = config.selected.includes(layout.id);
            check.dataset.layoutId = layout.id;
            check.onchange = () => {
                if (!check.checked && config.selected.length === 1) { check.checked = true; return; }
                config.selected = check.checked ? [...config.selected, layout.id] : config.selected.filter(id => id !== layout.id);
                render();
            };
            const preview = element('span', '', 'layout-mini');
            for (const zone of layout.zones) {
                const [x, y, width, height] = zoneParts(zone), part = element('span');
                Object.assign(part.style, {left: `${x * 100}%`, top: `${y * 100}%`, width: `${width * 100}%`, height: `${height * 100}%`});
                preview.append(part);
            }
            label.prepend(preview); label.prepend(check); row.append(label);
            const actions = element('div', '', 'row-actions');
            [-1, 1].forEach(delta => {
                const arrow = element('button', delta < 0 ? '↑' : '↓');
                arrow.setAttribute('aria-label', text(delta < 0 ? 'Move up' : 'Move down', delta < 0 ? '위로 이동' : '아래로 이동'));
                const index = config.selected.indexOf(layout.id);
                arrow.disabled = index < 0 || index + delta < 0 || index + delta >= config.selected.length;
                arrow.onclick = () => { [config.selected[index], config.selected[index + delta]] = [config.selected[index + delta], config.selected[index]]; render(); };
                actions.append(arrow);
            });
            const custom = config.custom.find(item => item.id === layout.id);
            if (custom) {
                const edit = element('button', text('Edit', '편집')); edit.onclick = () => editor(custom); actions.append(edit);
                const remove = element('button', text('Delete', '삭제')); remove.onclick = () => {
                    config.custom = config.custom.filter(item => item.id !== custom.id);
                    config.selected = config.selected.filter(id => id !== custom.id);
                    if (!config.selected.length) config.selected = [...DEFAULT_LAYOUT_IDS]; render();
                }; actions.append(remove);
            }
            row.append(actions); list.append(row);
        });
        section.append(list);
        const add = element('button', text('Create grid layout', '격자 배치 만들기')); add.dataset.createLayout = '';
        add.onclick = () => editor(null); section.append(add);
        const restore = element('button', text('Use the original defaults', '기본 배치로 되돌리기'));
        restore.onclick = () => { config = {...defaultLayoutConfig(), custom: config.custom}; render(); }; section.append(restore);
        for (const monitor of monitors ?? []) {
            const details = element('details');
            details.append(element('summary', `${monitor.id} · ${monitor.width} × ${monitor.height}${monitor.inches >= 8 ? ` · ${monitor.inches.toFixed(1)}″` : ''}`));
            const override = config.monitors[monitor.id] ?? {mode: 'inherit', count: 6, inches: 0};
            const update = (key, value) => { config.monitors[monitor.id] = {...override, ...config.monitors[monitor.id], [key]: value}; };
            labelInput(details, text('Number of layouts', '배치 개수'), select([text('Use the main setting', '공통 설정 사용'), ...names],
                ['inherit', ...modes], override.mode, value => update('mode', value)));
            labelInput(details, text('Manual count', '수동 개수'), number(override.count, 1, 24, value => update('count', value)));
            const inches = number(override.inches, 0, 100, value => update('inches', value)); inches.step = 0.1;
            labelInput(details, text('Diagonal in inches (0 = detected size)', '대각선 인치수 (0 = 자동 감지)'), inches);
            section.append(details);
        }
    };
    const editor = original => {
        const dialog = element('dialog', '', 'grid-editor');
        dialog.append(element('h2', text(original ? 'Edit grid layout' : 'Create grid layout', original ? '격자 배치 편집' : '격자 배치 만들기')));
        const name = element('input'); name.placeholder = text('Layout name', '배치 이름'); name.value = original?.name ?? ''; name.maxLength = 60;
        name.dataset.layoutName = ''; dialog.append(name);
        let columns = original?.columns ?? 3, rows = original?.rows ?? 2;
        let regions = original?.regions.map(region => [...region]) ?? [], start = null, end = null, keyboardStart = null;
        const history = [];
        const message = element('p', '', 'message');
        const tools = element('div', '', 'buttons');
        const grid = element('div', '', 'editor-grid'); grid.dataset.editorGrid = '';
        const redraw = () => {
            grid.replaceChildren(); grid.style.gridTemplateColumns = `repeat(${columns}, 1fr)`;
            grid.style.gridTemplateRows = `repeat(${rows}, 1fr)`;
            const pending = start && end ? gridSelection(columns, rows, start, end) : null;
            for (let y = 0; y < rows; y++) {
                for (let x = 0; x < columns; x++) {
                    const index = regions.findIndex(([rx, ry, w, h]) => x >= rx && x < rx + w && y >= ry && y < ry + h);
                    const cell = element('button', index >= 0 ? String(index + 1) : '');
                    cell.setAttribute('aria-label', `${x + 1}, ${y + 1}`);
                    if (index >= 0) cell.style.background = ['#515e7a', '#725b77', '#4f7770'][index % 3];
                    if (pending && x >= pending[0] && x < pending[0] + pending[2] && y >= pending[1] && y < pending[1] + pending[3]) cell.className = 'pending';
                    cell.onclick = event => {
                        if (event.detail !== 0) return;
                        if (!keyboardStart) { keyboardStart = [x, y]; message.textContent = text('Choose the opposite corner.', '반대쪽 모서리를 선택하세요.'); }
                        else { add(gridSelection(columns, rows, keyboardStart, [x, y])); keyboardStart = null; }
                    };
                    grid.append(cell);
                }
            }
        };
        const update = next => { history.push(regions); regions = next; message.textContent = ''; redraw(); };
        const add = rectangle => {
            try { update(addGridRegion(regions, rectangle)); }
            catch (error) { message.textContent = labels[error.message] ?? error.message; }
        };
        const point = event => { const rect = grid.getBoundingClientRect(); return [
            Math.floor((event.clientX - rect.x) / rect.width * columns), Math.floor((event.clientY - rect.y) / rect.height * rows)]; };
        grid.onpointerdown = event => { event.preventDefault(); start = end = point(event); grid.setPointerCapture(event.pointerId); redraw(); };
        grid.onpointermove = event => { if (start) { end = point(event); redraw(); } };
        grid.onpointerup = event => {
            if (!start) return;
            end = point(event);
            const rectangle = gridSelection(columns, rows, start, end);
            const index = rectangle[2] === 1 && rectangle[3] === 1 ? regions.findIndex(([x, y, w, h]) =>
                rectangle[0] >= x && rectangle[0] < x + w && rectangle[1] >= y && rectangle[1] < y + h) : -1;
            start = end = null;
            if (index >= 0) update(regions.filter((_, i) => i !== index)); else add(rectangle);
        };
        grid.onpointercancel = () => { start = end = null; redraw(); };
        labelInput(dialog, text('Columns', '열'), number(columns, 1, 12, value => { columns = value; regions = []; history.length = 0; redraw(); }));
        labelInput(dialog, text('Rows', '행'), number(rows, 1, 12, value => { rows = value; regions = []; history.length = 0; redraw(); }));
        dialog.append(element('p', text('Drag across cells to add a region; click a region to remove it. Keyboard: activate its two opposite corners.',
            '격자를 드래그해 영역을 추가하고 클릭해 삭제합니다. 키보드로는 두 모서리를 차례로 선택하세요.')));
        dialog.append(grid, message);
        const undo = element('button', text('Undo', '되돌리기')); undo.onclick = () => { if (history.length) { regions = history.pop(); redraw(); } }; tools.append(undo);
        const fill = element('button', text('Fill remaining cells', '남은 칸 채우기')); fill.dataset.fillGrid = '';
        fill.onclick = () => { try { update(fillGrid(columns, rows, regions)); } catch (error) { message.textContent = labels[error.message] ?? error.message; } }; tools.append(fill);
        const clear = element('button', text('Clear', '모두 지우기')); clear.onclick = () => update([]); tools.append(clear);
        const cancel = element('button', text('Cancel', '취소')); cancel.onclick = () => dialog.remove(); tools.append(cancel);
        const save = element('button', text('Save layout', '배치 저장')); save.dataset.saveLayout = '';
        save.onclick = () => {
            try {
                const layout = {id: original?.id ?? `custom-${crypto.randomUUID()}`, name: name.value.trim(), ...validateGrid({columns, rows, regions})};
                const next = structuredClone(config), index = next.custom.findIndex(item => item.id === layout.id);
                if (index >= 0) next.custom[index] = layout; else { next.custom.push(layout); next.selected.push(layout.id); }
                config = validateLayoutConfig(next); dialog.remove(); render();
            } catch (error) { message.textContent = labels[error.message] ?? error.message; }
        }; tools.append(save); dialog.append(tools);
        document.body.append(dialog); dialog.showModal(); redraw();
        dialog.addEventListener('close', () => dialog.remove());
    };
    render();
    return {value: () => validateLayoutConfig(config), reset: () => { config = defaultLayoutConfig(); render(); }};
}
