// shared/js/data-cache.js

/** 存放所有已請求過的 JSON Promise（key: 檔案 URL） */
const jsonCache = new Map();

/**
 * 讀取並快取靜態 JSON（同一頁面生命週期內，相同 URL 只會發出 1 次網路請求）
 * @param {string} url - JSON 檔案路徑（例如 './shared/data/realms.json'）
 * @param {object} [options]
 * @param {boolean} [options.force=false] - 設為 true 時略過快取，強制重新抓取
 * @returns {Promise<any>}
 */
export function fetchJSON(url, { force = false } = {}) {
    if (!force && jsonCache.has(url)) {
        return jsonCache.get(url);
    }

    const request = fetch(url)
        .then((res) => {
            if (!res.ok) {
                throw new Error(`無法載入 ${url} (HTTP ${res.status})`);
            }
            return res.json();
        })
        .catch((err) => {
            // 請求失敗時移除快取，方便下次重試
            jsonCache.delete(url);
            throw err;
        });

    jsonCache.set(url, request);
    return request;
}

/**
 * 手動清除快取（選用）
 * @param {string} [url] - 有傳入則只清除該檔案；不傳則清空全部
 */
export function clearJSONCache(url) {
    if (url) {
        jsonCache.delete(url);
    } else {
        jsonCache.clear();
    }
}