// shared/js/router.js
import { detectLang, loadLanguage, applyTranslations, t } from './i18n.js';
import { SITE_CONFIG } from './config.js';
import { createNavItem } from './components.js';
import { initFeedback } from './feedback.js';

/**
 * 註冊所有允許載入的工具（嚴格白名單）
 * 未來新增工具時，只需在此物件新增一筆設定即可。
 */
const TOOLS = Object.freeze({
    cultivation: Object.freeze({
        html: './tools/cultivation/view.html',
        css: './tools/cultivation/style.css',
        module: '../../tools/cultivation/js/index.js'
    })
});

/**
 * 左側側邊欄顯示的工具清單（含規劃中、不可點擊項目）
 * 未來工具開發完成時，在 TOOLS 註冊並將 disabled 改為 false 即可。
 */
const NAV_ITEMS = Object.freeze([
    Object.freeze({
        toolKey: 'cultivation',
        labelKey: 'nav.cultivation',
        label: '修為計算機',
        disabled: false
    }),
    Object.freeze({
        toolKey: 'artifact-sim',
        labelKey: 'nav.artifact_sim',
        label: '裝備強化計算',
        disabled: true,
        badgeKey: 'nav.coming_soon',
        badgeText: '開發中'
    })
]);

const DEFAULT_TOOL = 'cultivation';
const LANG_BADGE_MAP = Object.freeze({
    'zh-TW': 'TW',
    'zh-CN': 'CN',
    en: 'EN'
});

let activeToolKey = null;
let activeModule = null;
let currentAbortController = null;

/**
 * 統一將 config.js 中的外部網址注入頁面 [data-external-link] 元素
 */
function applyExternalLinks() {
    document.querySelectorAll('[data-external-link]').forEach((el) => {
        const key = el.getAttribute('data-external-link');
        const url = SITE_CONFIG.externalLinks[key];
        if (url && /^https?:\/\//i.test(url)) {
            el.setAttribute('href', url);
        } else {
            el.removeAttribute('href');
        }
    });
}

/**
 * 安全解析 HTML 片段：移除潛在危險標籤與內嵌事件屬性
 * @param {string} rawHtml
 * @returns {DocumentFragment}
 */
function sanitizeHtmlFragment(rawHtml) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(rawHtml, 'text/html');

    // 移除危險標籤
    doc.querySelectorAll('script, iframe, object, embed, link[rel="import"], style, base, meta').forEach((el) => {
        el.remove();
    });

    // 移除所有內嵌 on* 事件屬性與危險協定連結
    doc.querySelectorAll('*').forEach((el) => {
        for (const attr of Array.from(el.attributes)) {
            const name = attr.name.toLowerCase();
            const val = attr.value.replace(/[\u0000-\u001F\s]+/g, '').toLowerCase();
            if (
                name.startsWith('on') ||
                ((name === 'href' || name === 'src') &&
                    (val.startsWith('javascript:') || val.startsWith('vbscript:') || val.startsWith('data:text/html')))
            ) {
                el.removeAttribute(attr.name);
            }
        }
    });

    const fragment = document.createDocumentFragment();
    while (doc.body.firstChild) {
        fragment.appendChild(doc.body.firstChild);
    }
    return fragment;
}

/**
 * 使用 createNavItem() 動態渲染左側工具導覽列
 */
function renderSidebarNav(currentToolKey) {
    const navContainer = document.getElementById('sidebar-nav');
    if (!navContainer) return;

    const fragment = document.createDocumentFragment();
    NAV_ITEMS.forEach((item) => {
        const isActive = !item.disabled && item.toolKey === currentToolKey;
        const node = createNavItem({
            toolKey: item.toolKey,
            labelKey: item.labelKey,
            label: item.label,
            active: isActive,
            disabled: Boolean(item.disabled),
            badgeKey: item.badgeKey || '',
            badgeText: item.badgeText || ''
        });
        if (isActive) {
            node.setAttribute('aria-current', 'page');
        }
        fragment.appendChild(node);
    });

    navContainer.replaceChildren(fragment);
    applyTranslations(navContainer);
}

/**
 * 切換工具專屬樣式表
 */
function updateToolStylesheet(cssPath) {
    const linkEl = document.getElementById('tool-style');
    if (!linkEl) return;

    if (cssPath) {
        linkEl.setAttribute('href', cssPath);
        linkEl.disabled = false;
    } else {
        linkEl.removeAttribute('href');
        linkEl.disabled = true;
    }
}

/**
 * 核心載入流程
 */
export async function loadTool(requestedToolKey = null, params = new URLSearchParams(window.location.search)) {
    const toolKey = Object.prototype.hasOwnProperty.call(TOOLS, requestedToolKey || params.get('tool'))
        ? (requestedToolKey || params.get('tool'))
        : DEFAULT_TOOL;

    const config = TOOLS[toolKey];
    const container = document.getElementById('app');
    if (!container) return;

    // 取消前一次尚未完成的載入請求（防止快速切換產生競態錯誤）
    if (currentAbortController) currentAbortController.abort();
    currentAbortController = new AbortController();
    const { signal } = currentAbortController;

    // 清理舊工具資源
    if (activeModule && typeof activeModule.unmount === 'function') {
        try {
            activeModule.unmount(container);
        } catch (err) {
            console.error('Tool unmount error:', err);
        }
    }

    renderSidebarNav(toolKey);
    updateToolStylesheet(config.css);

    try {
        // 並行載入語系字典與 HTML 視圖，提升載入效能
        const lang = detectLang(params);
        const [, htmlRes] = await Promise.all([
            loadLanguage(lang, toolKey),
            fetch(config.html, { signal, credentials: 'same-origin' })
        ]);

        if (!htmlRes.ok) throw new Error(`HTTP ${htmlRes.status}`);

        const rawHtml = await htmlRes.text();
        container.replaceChildren(sanitizeHtmlFragment(rawHtml));
        applyTranslations(container);
        renderSidebarNav(toolKey); // 確保語系載入完成後側邊欄文字與徽章同步更新

        // 動態載入工具邏輯模組
        const mod = await import(config.module);
        if (signal.aborted) return;

        activeToolKey = toolKey;
        activeModule = mod;

        if (typeof mod.mount === 'function') {
            mod.mount(container, params);
        }
    } catch (err) {
        if (err.name === 'AbortError') return;
        console.error('Failed to load tool:', err);

        const errEl = document.createElement('p');
        errEl.className = 'error-state';
        errEl.textContent = t('common.load_error') !== 'common.load_error'
            ? t('common.load_error')
            : '工具載入失敗，請重新整理頁面。';
        container.replaceChildren(errEl);
    }
}

/**
 * 綁定全站語系切換器與導覽攔截
 */
function bindGlobalControls() {
    applyExternalLinks();

    // 膠囊語系切換器
    const langToggle = document.getElementById('btn-lang-toggle');
    const langMenu = document.getElementById('lang-menu');
    const langBadge = document.getElementById('lang-badge');
    const initialLang = detectLang(new URLSearchParams(window.location.search));

    const setBadge = (lang) => {
        if (langBadge) langBadge.textContent = LANG_BADGE_MAP[lang] || 'TW';
    };
    setBadge(initialLang);

    const closeLangMenu = () => {
        if (langMenu) langMenu.hidden = true;
        if (langToggle) langToggle.setAttribute('aria-expanded', 'false');
    };

    if (langToggle && langMenu) {
        langToggle.addEventListener('click', (e) => {
            e.stopPropagation();
            const willOpen = langMenu.hidden;
            langMenu.hidden = !willOpen;
            langToggle.setAttribute('aria-expanded', String(willOpen));
        });

        langMenu.addEventListener('click', async (e) => {
            const option = e.target.closest('li[data-lang]');
            if (!option) return;
            const nextLang = option.getAttribute('data-lang');
            closeLangMenu();

            await loadLanguage(nextLang, activeToolKey);
            setBadge(nextLang);
            renderSidebarNav(activeToolKey || DEFAULT_TOOL);

            // 更新網址參數 ?lang= 但不重新載入頁面
            const url = new URL(window.location.href);
            url.searchParams.set('lang', nextLang);
            window.history.replaceState({}, '', url);

            // 通知當前工具語系已變更（方便工具重新格式化動態文字）
            if (activeModule && typeof activeModule.onLanguageChange === 'function') {
                activeModule.onLanguageChange(nextLang);
            }
        });

        document.addEventListener('click', closeLangMenu);
    }

    // 手機版抽屜式側邊欄
    const sidebar = document.getElementById('sidebar');
    const backdrop = document.getElementById('sidebar-backdrop');
    const menuToggle = document.getElementById('btn-menu-toggle');

    const closeSidebar = () => {
        sidebar?.classList.remove('is-open');
        if (backdrop) backdrop.hidden = true;
        menuToggle?.setAttribute('aria-expanded', 'false');
    };

    if (menuToggle && sidebar && backdrop) {
        menuToggle.addEventListener('click', () => {
            const willOpen = !sidebar.classList.contains('is-open');
            sidebar.classList.toggle('is-open', willOpen);
            backdrop.hidden = !willOpen;
            menuToggle.setAttribute('aria-expanded', String(willOpen));
        });
        backdrop.addEventListener('click', closeSidebar);
    }

    // 意見回饋彈窗（僅預留開關，串接最後實作）
    const fbDialog = document.getElementById('feedback-dialog');
    document.getElementById('btn-open-feedback')?.addEventListener('click', () => {
        closeSidebar();
        fbDialog?.showModal();
    });
    document.getElementById('btn-close-feedback')?.addEventListener('click', () => {
        fbDialog?.close();
    });

    initFeedback({ getActiveTool: () => activeToolKey || DEFAULT_TOOL });

    // 攔截站內 [data-nav] 連結，實現無刷新單頁切換
    document.addEventListener('click', (e) => {
        const link = e.target.closest('a[data-nav]');
        if (!link) return;
        const targetTool = link.getAttribute('data-nav');
        if (!Object.prototype.hasOwnProperty.call(TOOLS, targetTool)) return;

        e.preventDefault();
        closeSidebar();
        const url = new URL(window.location.href);
        url.searchParams.set('tool', targetTool);
        window.history.pushState({}, '', url);
        loadTool(targetTool, url.searchParams);
    });

    // 支援瀏覽器上一頁 / 下一頁
    window.addEventListener('popstate', () => {
        loadTool(null, new URLSearchParams(window.location.search));
    });
}

// 應用程式啟動
bindGlobalControls();
loadTool();