// shared/js/components.js

/**
 * 內部共用：套用文字與 data-i18n 屬性（安全使用 textContent，杜絕 XSS）
 */
function applyText(el, textKey, fallbackText) {
    if (textKey) el.setAttribute('data-i18n', textKey);
    if (fallbackText !== undefined && fallbackText !== null) {
        el.textContent = String(fallbackText);
    }
    return el;
}

/**
 * 內部共用：建立欄位下方選填的備註文字
 */
function createOptionalHint(hintKey, hintText) {
    if (!hintKey && !hintText) return null;
    const span = document.createElement('span');
    span.className = 'field-hint';
    return applyText(span, hintKey, hintText);
}

/**
 * 1. 數值輸入框（上方有說明、下方可選填備註、右側可選填單位後綴如 '%'）
 */
export function createNumberField({
    id = '',
    labelKey = '',
    label = '',
    hintKey = '',
    hint = '',
    value = 0,
    min = 0,
    max = undefined,
    step = 'any',
    bind = '',      // 對應 data-bind（直接存取 state）
    bindPct = '',   // 對應 data-bind-pct（百分比 ↔ 小數自動換算）
    suffix = ''     // ★ 新增：右側單位後綴，例如 '%'
} = {}) {
    const wrap = document.createElement('div');
    wrap.className = 'field-item';

    const labelEl = document.createElement('label');
    if (id) labelEl.setAttribute('for', id);
    applyText(labelEl, labelKey, label);
    wrap.appendChild(labelEl);

    const input = document.createElement('input');
    input.type = 'number';
    if (id) input.id = id;
    if (min !== undefined) input.min = String(min);
    if (max !== undefined) input.max = String(max);
    if (step !== undefined) input.step = String(step);
    input.value = String(value);

    if (bind) input.dataset.bind = bind;
    if (bindPct) input.dataset.bindPct = bindPct;

    // ★ 自動處理後綴單位：有傳 suffix，或有傳 bindPct 就預設顯示 '%'
    const finalSuffix = suffix || (bindPct ? '%' : '');
    if (finalSuffix) {
        const unitWrap = document.createElement('div');
        unitWrap.className = 'input-unit';

        const unitSpan = document.createElement('span');
        unitSpan.textContent = finalSuffix;

        unitWrap.append(input, unitSpan);
        wrap.appendChild(unitWrap);
    } else {
        wrap.appendChild(input);
    }

    const hintEl = createOptionalHint(hintKey, hint);
    if (hintEl) wrap.appendChild(hintEl);

    return wrap;
}

/**
 * 2. 下拉選單框（上方有說明、下方可選填備註）
 * options 格式：[{ value: 'white', label: '白', labelKey: 'quality.white' }, ...]
 */
export function createSelectField({
    id = '',
    labelKey = '',
    label = '',
    hintKey = '',
    hint = '',
    options = [],
    value = '',
    bind = ''
} = {}) {
    const wrap = document.createElement('div');
    wrap.className = 'field-item';

    const labelEl = document.createElement('label');
    if (id) labelEl.setAttribute('for', id);
    applyText(labelEl, labelKey, label);
    wrap.appendChild(labelEl);

    const select = document.createElement('select');
    if (id) select.id = id;
    if (bind) select.dataset.bind = bind;

    for (const optDef of options) {
        const opt = document.createElement('option');
        opt.value = String(optDef.value);
        applyText(opt, optDef.labelKey, optDef.label);
        if (String(optDef.value) === String(value)) opt.selected = true;
        select.appendChild(opt);
    }
    wrap.appendChild(select);

    const hintEl = createOptionalHint(hintKey, hint);
    if (hintEl) wrap.appendChild(hintEl);

    return wrap;
}

/**
 * 3. 圓角可折疊區塊（<details> + <summary>，內部自由傳入元件陣列）
 */
/**
 * 3. 圓角可折疊區塊（<details> + <summary>，內部自由傳入元件陣列）
 */
export function createCollapsibleBlock({
    badge = '',
    titleKey = '',
    title = '',
    open = false,
    bodyClass = 'block-body',
    metaId = '',        // ★ 新增：未來 JS 即時更新資訊用的元素 ID（如 'meta-cave'）
    metaText = '',      // ★ 新增：靜態預設文字（選填）
    metaNode = null,    // ★ 新增：若想放自訂 DOM（多個徽章或標籤）也可直接傳入
    children = []
} = {}) {
    const details = document.createElement('details');
    details.className = 'calc-block';
    if (open) details.open = true;

    const summary = document.createElement('summary');

    // 左側：編號徽章 + 標題
    const left = document.createElement('div');
    left.className = 'summary-left';

    if (badge) {
        const badgeEl = document.createElement('span');
        badgeEl.className = 'block-badge';
        badgeEl.textContent = badge;
        left.appendChild(badgeEl);
    }

    const titleEl = document.createElement('span');
    titleEl.className = 'block-title';
    applyText(titleEl, titleKey, title);
    left.appendChild(titleEl);
    summary.appendChild(left);

    // ★ 右側容器：預留資訊插槽（在箭頭左側）+ 展開/收合箭頭
    const right = document.createElement('div');
    right.className = 'summary-right';

    if (metaNode instanceof Node) {
        right.appendChild(metaNode);
    } else if (metaId || metaText) {
        const metaEl = document.createElement('span');
        metaEl.className = 'summary-meta';
        if (metaId) metaEl.id = metaId;
        if (metaText) metaEl.textContent = metaText;
        right.appendChild(metaEl);
    }

    // 右側展開/收合箭頭 SVG（使用 createElementNS 嚴格相容 CSP）
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('class', 'block-chevron');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    const poly = document.createElementNS(svgNS, 'polyline');
    poly.setAttribute('points', '6 9 12 15 18 9');
    svg.appendChild(poly);
    right.appendChild(svg);

    summary.appendChild(right);
    details.appendChild(summary);

    const body = document.createElement('div');
    body.className = bodyClass;
    for (const child of children) {
        if (child instanceof Node) body.appendChild(child);
    }
    details.appendChild(body);

    return details;
}

/**
 * 4. 勾選按鈕（<label> 包覆 checkbox，點擊文字即可勾選）
 */
export function createCheckbox({
    id = '',
    labelKey = '',
    label = '',
    checked = false,
    bindBool = ''
} = {}) {
    const labelEl = document.createElement('label');
    labelEl.className = 'inline-check';

    const input = document.createElement('input');
    input.type = 'checkbox';
    if (id) input.id = id;
    input.checked = Boolean(checked);
    if (bindBool) input.dataset.bindBool = bindBool;
    labelEl.appendChild(input);

    const textSpan = document.createElement('span');
    applyText(textSpan, labelKey, label);
    labelEl.appendChild(textSpan);

    return labelEl;
}

/**
 * 5. 工具列表的按鈕選項（供左側 Sidebar 動態渲染）
 */
export function createNavItem({
    toolKey = '',
    labelKey = '',
    label = '',
    active = false,
    disabled = false,
    badgeKey = '',   // 選填：例如 'nav.coming_soon'
    badgeText = ''   // 選填：例如 '即將推出'
} = {}) {
    const el = document.createElement(disabled ? 'span' : 'a');
    el.className = 'nav-item';

    if (disabled) {
        el.classList.add('is-disabled');
        el.setAttribute('aria-disabled', 'true');
    } else {
        el.href = `?tool=${encodeURIComponent(toolKey)}`;
        if (active) el.classList.add('is-active');
        el.dataset.nav = toolKey;
    }

    const textSpan = document.createElement('span');
    applyText(textSpan, labelKey, label);
    el.appendChild(textSpan);

    if (badgeKey || badgeText) {
        const badge = document.createElement('span');
        badge.className = 'nav-badge';
        applyText(badge, badgeKey, badgeText);
        el.appendChild(badge);
    }

    return el;
}

/**
 * 6. 各種文字元件（標題、備註、整列功能選項最左側的 title）
 * variant: 'sub' | 'row' | 'hint' | 'badge' | 'block'
 */
export function createText({
    variant = 'row',
    textKey = '',
    text = '',
    tag = ''
} = {}) {
    const map = {
        block: { defaultTag: 'span', className: 'block-title' },
        sub: { defaultTag: 'div', className: 'sub-group-title' },
        row: { defaultTag: 'span', className: 'treasure-name' }, // 整列最左側的 title
        hint: { defaultTag: 'span', className: 'field-hint' },
        badge: { defaultTag: 'span', className: 'field-badge-sub' }
    };

    const preset = map[variant] || map.row;
    const el = document.createElement(tag || preset.defaultTag);
    el.className = preset.className;
    return applyText(el, textKey, text);
}