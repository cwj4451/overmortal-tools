// shared/js/profile-store.js
import { saveData, loadData } from './storage.js';
import { deepMerge } from './utils.js';

/**
 * 建立某個工具專用的多方案管理器
 * @param {object} options
 * @param {string} options.scope - 工具命名空間（例如 'cultivation'）
 * @param {object} options.defaultState - 該工具的預設狀態物件
 * @param {string} [options.profilesKey='profiles'] - localStorage 儲存多方案的 key
 * @param {string} [options.legacyKey='state'] - 舊版單一存檔 key（有值時會自動遷移）
 * @param {string} [options.defaultName='主方案'] - 第一個預設方案名稱
 */
export function createProfileStore({
    scope,
    defaultState,
    profilesKey = 'profiles',
    legacyKey = 'state',
    defaultName = '主方案'
}) {
    const mergeWithDefault = (raw) => deepMerge(defaultState, raw);

    /** 讀取或初始化方案集合（自動相容並遷移舊版單一存檔） */
    function load() {
        const saved = loadData(scope, profilesKey, null);
        if (saved && saved.items && Object.keys(saved.items).length > 0) {
            return saved;
        }

        const legacyState = legacyKey ? loadData(scope, legacyKey, null) : null;
        const id = 'p_' + Date.now();
        const initial = {
            activeId: id,
            items: {
                [id]: {
                    name: defaultName,
                    state: mergeWithDefault(legacyState)
                }
            }
        };
        saveData(scope, profilesKey, initial);
        return initial;
    }

    const store = load();

    /** 取得當前啟用方案的深拷貝 state */
    function getActiveState() {
        return mergeWithDefault(store.items[store.activeId]?.state);
    }

    /** 儲存當前 state 進啟用中的方案（使用深拷貝防止方案間共用子物件） */
    function saveActive(activeState) {
        if (store.items[store.activeId]) {
            store.items[store.activeId].state = structuredClone(activeState);
        }
        saveData(scope, profilesKey, store);
    }

    /** 切換方案（會先將傳入的 currentState 存回原方案，再回傳新方案的 state） */
    function switchTo(targetId, currentState) {
        if (!store.items[targetId]) return null;
        saveActive(currentState);
        store.activeId = targetId;
        saveData(scope, profilesKey, store);
        return getActiveState();
    }

    /** 新增方案（以傳入的 nextState 作為內容；匯入外部資料時請傳 false，避免覆蓋原方案） */
    function add(name, nextState, saveCurrentBeforeAdd = true) {
        const trimmed = (name || '').trim();
        if (!trimmed) return null;
        if (saveCurrentBeforeAdd) {
            saveActive(nextState);
        }
        const newId = 'p_' + Date.now();
        store.items[newId] = {
            name: trimmed,
            state: structuredClone(nextState)
        };
        store.activeId = newId;
        saveData(scope, profilesKey, store);
        return newId;
    }

    /** 重新命名當前方案 */
    function rename(newName) {
        const trimmed = (newName || '').trim();
        const current = store.items[store.activeId];
        if (!trimmed || !current) return false;
        current.name = trimmed;
        saveData(scope, profilesKey, store);
        return true;
    }

    /** 刪除當前方案（至少保留一組），成功時回傳切換後的 state，失敗回傳 null */
    function removeActive() {
        const keys = Object.keys(store.items);
        if (keys.length <= 1) return null;
        delete store.items[store.activeId];
        store.activeId = Object.keys(store.items)[0];
        saveData(scope, profilesKey, store);
        return getActiveState();
    }

    /** 渲染方案 <select> 下拉選單 */
    function renderSelect(selectEl) {
        if (!selectEl) return;
        selectEl.textContent = '';
        for (const [id, item] of Object.entries(store.items)) {
            const opt = document.createElement('option');
            opt.value = id;
            opt.textContent = item.name;
            if (id === store.activeId) opt.selected = true;
            selectEl.appendChild(opt);
        }
    }

    return {
        get activeId() { return store.activeId; },
        get activeItem() { return store.items[store.activeId]; },
        get count() { return Object.keys(store.items).length; },
        getActiveState,
        saveActive,
        switchTo,
        add,
        rename,
        removeActive,
        renderSelect
    };
}