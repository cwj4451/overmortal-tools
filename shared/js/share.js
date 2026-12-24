// shared/js/share.js

/**
 * 將任意 JSON 物件編碼為 URL 安全的 Base64 字串（支援 UTF-8 中文）
 */
function encodeState(obj) {
    const json = JSON.stringify(obj);
    const bytes = new TextEncoder().encode(json);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary)
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
}

/**
 * 將 URL 安全的 Base64 字串還原為物件；若格式錯誤則回傳 null
 */
function decodeState(encoded) {
    try {
        let base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
        while (base64.length % 4) base64 += '=';
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
        }
        const json = new TextDecoder().decode(bytes);
        return JSON.parse(json);
    } catch {
        return null;
    }
}

/**
 * 產生包含當前工具與狀態資料的分享網址
 * @param {object} options
 * @param {string} options.tool - 工具 ID（例如 'cultivation'）
 * @param {object} options.state - 要分享的狀態物件
 * @param {string} [options.name] - 分享的方案名稱（選填）
 * @param {string} [options.lang] - 當前語系（選填）
 * @returns {string} 完整分享網址
 */
export function buildShareUrl({ tool, state, name = '', lang = '' }) {
    const url = new URL(window.location.href);
    url.search = ''; // 清空舊參數，保持連結乾淨
    url.searchParams.set('tool', tool);
    if (lang) url.searchParams.set('lang', lang);
    if (name) url.searchParams.set('name', name);
    url.searchParams.set('data', encodeState(state));
    return url.toString();
}

const MAX_SHARE_DATA_LENGTH = 16384; // 限制分享連結最大 16KB

/**
 * 從當前網址讀取並解碼分享資料（若無或失敗則回傳 null）
 * @returns {{ name: string, state: object } | null}
 */
export function readShareDataFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const rawData = params.get('data');
    if (!rawData || rawData.length > MAX_SHARE_DATA_LENGTH) return null;

    const state = decodeState(rawData);
    if (!state || typeof state !== 'object' || Array.isArray(state)) return null;

    return {
        name: (params.get('name') || '').slice(0, 64),
        state
    };
}

/**
 * 清除網址上的 data 與 name 參數（避免重新整理時重複匯入）
 */
export function clearShareParamsFromUrl() {
    const url = new URL(window.location.href);
    url.searchParams.delete('data');
    url.searchParams.delete('name');
    window.history.replaceState({}, '', url.toString());
}

/**
 * 複製文字至剪貼簿（含舊瀏覽器 fallback）
 * @param {string} text
 * @returns {Promise<boolean>}
 */
export async function copyToClipboard(text) {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(textarea);
        return ok;
    }
}