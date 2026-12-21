// shared/js/i18n.js

const SUPPORTED_LANGS = Object.freeze(['zh-TW', 'zh-CN', 'en']);
const DEFAULT_LANG = 'zh-TW';
const STORAGE_KEY = 'om_lang';
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/** @type {Map<string, Record<string, any>>} 字典快取：key 格式為 "scope:lang" */
const dictCache = new Map();

let currentLang = DEFAULT_LANG;
let currentToolScope = null;

/**
 * 驗證並正規化語系代碼（白名單）
 * @param {string | null | undefined} lang
 * @returns {string}
 */
export function normalizeLang(lang) {
    if (!lang || typeof lang !== 'string') return DEFAULT_LANG;
    const cleaned = lang.trim();
    if (SUPPORTED_LANGS.includes(cleaned)) return cleaned;

    const lower = cleaned.toLowerCase();
    if (lower.startsWith('en')) return 'en';
    if (lower === 'zh-cn' || lower === 'zh-sg' || lower === 'zh-hans') return 'zh-CN';
    if (lower.startsWith('zh')) return 'zh-TW';
    return DEFAULT_LANG;
}

/**
 * 依優先順序偵測語系：?lang= → localStorage → navigator.language
 * @param {URLSearchParams} [params]
 * @returns {string}
 */
export function detectLang(params = new URLSearchParams(window.location.search)) {
    const urlLang = params.get('lang');
    if (urlLang && SUPPORTED_LANGS.includes(urlLang)) {
        return urlLang;
    }

    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved && SUPPORTED_LANGS.includes(saved)) {
            return saved;
        }
    } catch {
        // 無痕模式或停用 localStorage 時靜默降級
    }

    return normalizeLang(navigator.language);
}

/**
 * 安全地從巢狀物件讀取鍵值（防止 Prototype Pollution）
 */
function safeGet(obj, keyPath) {
    if (!obj || typeof keyPath !== 'string') return undefined;
    const keys = keyPath.split('.');
    let current = obj;

    for (const key of keys) {
        if (FORBIDDEN_KEYS.has(key)) return undefined;
        if (current === null || typeof current !== 'object') return undefined;
        if (!Object.prototype.hasOwnProperty.call(current, key)) return undefined;
        current = current[key];
    }
    return typeof current === 'string' ? current : undefined;
}

/**
 * 載入單一 JSON 字典並快取
 */
async function fetchDict(cacheKey, url) {
    if (dictCache.has(cacheKey)) {
        return dictCache.get(cacheKey);
    }
    try {
        const res = await fetch(url, { credentials: 'same-origin' });
        if (!res.ok) return {};
        const data = await res.json();
        dictCache.set(cacheKey, data && typeof data === 'object' ? data : {});
        return dictCache.get(cacheKey);
    } catch {
        dictCache.set(cacheKey, {});
        return {};
    }
}

/**
 * 載入全站共用字典與指定工具字典
 * @param {string} lang
 * @param {string | null} [toolScope]
 */
export async function loadLanguage(lang, toolScope = currentToolScope) {
    const targetLang = normalizeLang(lang);
    currentLang = targetLang;
    currentToolScope = toolScope || null;

    const tasks = [
        fetchDict(`shared:${targetLang}`, `./shared/i18n/${targetLang}.json`)
    ];

    if (currentToolScope) {
        tasks.push(
            fetchDict(
                `${currentToolScope}:${targetLang}`,
                `./tools/${encodeURIComponent(currentToolScope)}/i18n/${targetLang}.json`
            )
        );
    }

    await Promise.all(tasks);

    document.documentElement.lang = targetLang;
    try {
        localStorage.setItem(STORAGE_KEY, targetLang);
    } catch {
        // 忽略儲存錯誤
    }

    applyTranslations(document);

    // ★ 新增：通知各工具語系已切換完成，方便重繪 JS 動態產生的文字（如摘要與單位）
    window.dispatchEvent(new CustomEvent('om:lang-change', { detail: { lang: targetLang } }));

    return targetLang;
}

/**
 * 翻譯單一鍵值，並支援佔位符替換，例如 t('time_format', { days: 10, hours: 5 })
 * @param {string} key
 * @param {Record<string, string | number>} [vars]
 * @returns {string}
 */
export function t(key, vars = undefined) {
    let template;

    if (currentToolScope) {
        const toolDict = dictCache.get(`${currentToolScope}:${currentLang}`);
        template = safeGet(toolDict, key);
    }

    if (template === undefined) {
        const sharedDict = dictCache.get(`shared:${currentLang}`);
        template = safeGet(sharedDict, key);
    }

    if (template === undefined) {
        return key;
    }

    if (!vars || typeof vars !== 'object') {
        return template;
    }

    return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, token) => {
        return Object.prototype.hasOwnProperty.call(vars, token)
            ? String(vars[token])
            : `{${token}}`;
    });
}

/**
 * 將翻譯安全套用至指定容器內的 DOM 元素（僅使用 textContent / setAttribute）
 * @param {ParentNode} root
 */
export function applyTranslations(root = document) {
    root.querySelectorAll('[data-i18n]').forEach((el) => {
        const key = el.getAttribute('data-i18n');
        const translated = t(key);
        if (translated !== key) {
            el.textContent = translated;
        }
    });

    root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
        const key = el.getAttribute('data-i18n-placeholder');
        const translated = t(key);
        if (translated !== key) {
            el.setAttribute('placeholder', translated);
        }
    });

    root.querySelectorAll('[data-i18n-title]').forEach((el) => {
        const key = el.getAttribute('data-i18n-title');
        const translated = t(key);
        if (translated !== key) {
            el.setAttribute('title', translated);
        }
    });
}

export function getCurrentLang() {
    return currentLang;
}

export function getSupportedLangs() {
    return SUPPORTED_LANGS;
}