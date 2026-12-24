// shared/js/utils.js
import { getCurrentLang } from './i18n.js';

/**
 * 依當前語系縮寫格式化數字：英文用 K/M/B，中文用 萬/億
 * @param {number} val
 * @returns {string}
 */
export function fmtNum(val) {
    const n = Number(val) || 0;
    const lang = getCurrentLang();
    if (lang === 'en') {
        if (Math.abs(n) >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
        if (Math.abs(n) >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
        if (Math.abs(n) >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
        return Math.round(n).toLocaleString('en-US');
    }
    const unitYi = lang === 'zh-CN' ? '亿' : '億';
    const unitWan = lang === 'zh-CN' ? '万' : '萬';
    if (Math.abs(n) >= 1e8) return `${(n / 1e8).toFixed(2)}${unitYi}`;
    if (Math.abs(n) >= 1e4) return `${(n / 1e4).toFixed(1)}${unitWan}`;
    return Math.round(n).toLocaleString('en-US');
}

/**
 * 透過點號路徑讀取巢狀物件（例如 'treasures.bottle.star'）
 */
export function getByPath(obj, path) {
    return path.split('.').reduce((acc, k) => (acc ? acc[k] : undefined), obj);
}

/**
 * 透過點號路徑寫入巢狀物件（若中間層不存在會自動建立）
 */
export function setByPath(obj, path, value) {
    const keys = path.split('.');
    const last = keys.pop();
    const target = keys.reduce((acc, k) => (acc[k] ??= {}), obj);
    target[last] = value;
}

/**
 * 深層合併物件（以 base 為骨架，用 patch 逐層覆蓋；避免舊存檔缺少子欄位時變成 undefined）
 * @param {object} base - 預設物件
 * @param {object} patch - 外部傳入的資料物件
 * @returns {object} 深拷貝合併後的新物件
 */
export function deepMerge(base, patch) {
    const result = structuredClone(base);
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
        return result;
    }

    for (const [key, val] of Object.entries(patch)) {
        if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;

        const baseVal = result[key];
        const isPlainObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

        if (isPlainObj(baseVal) && isPlainObj(val)) {
            result[key] = deepMerge(baseVal, val);
        } else if (val !== undefined) {
            result[key] = structuredClone(val);
        }
    }
    return result;
}