// shared/js/storage.js

const PREFIX = 'om_';

/**
 * 組合帶命名空間的儲存鍵名，例如 om_cultivation_state
 * @param {string} scope - 工具或模組名稱
 * @param {string} key - 資料鍵名
 * @returns {string}
 */
function buildKey(scope, key) {
    return `${PREFIX}${scope}_${key}`;
}

/**
 * 儲存資料（自動 JSON 序列化）
 * @param {string} scope
 * @param {string} key
 * @param {any} value
 * @returns {boolean} 是否寫入成功
 */
export function saveData(scope, key, value) {
    try {
        localStorage.setItem(buildKey(scope, key), JSON.stringify(value));
        return true;
    } catch {
        // 無痕模式停用或空間已滿時靜默降級
        return false;
    }
}

/**
 * 讀取資料（自動 JSON 反序列化，失敗回傳 fallback）
 * @template T
 * @param {string} scope
 * @param {string} key
 * @param {T} [fallback=null]
 * @returns {T}
 */
export function loadData(scope, key, fallback = null) {
    try {
        const raw = localStorage.getItem(buildKey(scope, key));
        if (raw === null) return fallback;
        return JSON.parse(raw);
    } catch {
        return fallback;
    }
}

/**
 * 移除指定資料
 * @param {string} scope
 * @param {string} key
 */
export function removeData(scope, key) {
    try {
        localStorage.removeItem(buildKey(scope, key));
    } catch {
        // 忽略錯誤
    }
}