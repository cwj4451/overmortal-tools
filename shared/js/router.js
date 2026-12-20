// shared/js/router.js
import { detectLang, loadLanguage, applyTranslations, t } from './i18n.js';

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

const DEFAULT_TOOL = 'cultivation';

let activeToolKey = null;
let activeModule = null;
let currentAbortController = null;

/**
 * 安全解析 HTML 片段：移除潛在危險標籤與內嵌事件屬性
 * @param {string} rawHtml
 * @returns {DocumentFragment}
 */
function sanitizeHtmlFragment(rawHtml) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(rawHtml, 'text/html');

    // 移除危險標籤
    doc.querySelectorAll('script, iframe, object, embed, link[rel="import"]').forEach((el) => {
        el.remove();
    });

    // 移除所有內嵌 on* 事件屬性與 javascript: 連結
    doc.querySelectorAll('*').forEach((el) => {
        for (const attr of Array.from(el.attributes)) {
            const name = attr.name.toLowerCase();
            const val = attr.value.trim().toLowerCase();
            if (name.startsWith('on') || ((name === 'href' || name === 'src') && val.startsWith('javascript:'))) {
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
 * 更新導覽列 active 狀態
 */
function updateNavHighlight(toolKey) {
    document.querySelectorAll('[data-nav]').forEach((link) => {
        const isActive = link.getAttribute('data-nav') === toolKey;
        link.classList.toggle('is-active', isActive);
        if (isActive) {
            link.setAttribute('aria-current', 'page');
        } else {
            link.removeAttribute('aria-current');
        }
    });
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
    if (currentAbortController) {
        currentAbortController.abort();
    }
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

    updateNavHighlight(toolKey);
    updateToolStylesheet(config.css);

    try {
        // 並行載入語系字典與 HTML 視圖，提升載入效能
        const lang = detectLang(params);
        const [, htmlRes] = await Promise.all([
            loadLanguage(lang, toolKey),
            fetch(config.html, { signal, credentials: 'same-origin' })
        ]);

        if (!htmlRes.ok) {
            throw new Error(`HTTP ${htmlRes.status}`);
        }

        const rawHtml = await htmlRes.text();
        const fragment = sanitizeHtmlFragment(rawHtml);

        container.replaceChildren(fragment);
        applyTranslations(container);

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
    const langSelect = document.getElementById('lang-select');
    const params = new URLSearchParams(window.location.search);
    const initialLang = detectLang(params);

    if (langSelect) {
        langSelect.value = initialLang;
        langSelect.addEventListener('change', async (e) => {
            const nextLang = e.target.value;
            await loadLanguage(nextLang, activeToolKey);

            // 更新網址參數 ?lang= 但不重新載入頁面
            const url = new URL(window.location.href);
            url.searchParams.set('lang', nextLang);
            window.history.replaceState({}, '', url);

            // 通知當前工具語系已變更（方便工具重新格式化動態文字）
            if (activeModule && typeof activeModule.onLanguageChange === 'function') {
                activeModule.onLanguageChange(nextLang);
            }
        });
    }

    // 攔截站內 [data-nav] 連結，實現無刷新單頁切換
    document.addEventListener('click', (e) => {
        const link = e.target.closest('a[data-nav]');
        if (!link) return;
        const targetTool = link.getAttribute('data-nav');
        if (!Object.prototype.hasOwnProperty.call(TOOLS, targetTool)) return;

        e.preventDefault();
        const url = new URL(window.location.href);
        url.searchParams.set('tool', targetTool);
        window.history.pushState({}, '', url);
        loadTool(targetTool, url.searchParams);
    });

    // 支援瀏覽器上一頁 / 下一頁
    window.addEventListener('popstate', () => {
        const nextParams = new URLSearchParams(window.location.search);
        loadTool(null, nextParams);
    });
}

// 應用程式啟動
bindGlobalControls();
loadTool();