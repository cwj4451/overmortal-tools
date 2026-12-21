// tools/cultivation/js/index.js
import { applyTranslations, t } from '../../../shared/js/i18n.js'; import { saveData, loadData } from '../../../shared/js/storage.js';
import { renderCultivationSections } from './sections.js';

const STORAGE_SCOPE = 'cultivation';
const STORAGE_KEY = 'state';

// tools/cultivation/js/index.js

const DEFAULT_STATE = {
    target: {
        calcDirection: 'main',
        realm: 'R4',        // 依你 realms.json 的實際 ID 調整
        stage: 'early',
        percent: 0,
        calcDays: 30
    },
    directions: {
        main: { realm: 'R4', stage: 'early', percent: 0 },
        sub: { realm: 'R4', stage: 'early', percent: 0 },
        third: { realm: 'R4', stage: 'early', percent: 0 },
        fourth: { realm: 'R4', stage: 'early', percent: 0 }
    },
    cave: {
        aura: 0,
        rate: 0,
        extraRate: 0,
        stoneQuality: 'white'
    },
    tuna: {
        artifactBlue: 0,
        artifactPurple: 0,
        artifactGold: 0,
        artifactRed: 0,
        technique: 0,
        friend: 0,
        starMark: 0,
        rift: 0
    },
    pills: {
        totalLimit: 0,
        countBlue: 0,
        countPurple: 0,
        countGold: 0,
        expBlue: 0,
        expPurple: 0,
        expGold: 0,
        expRed: 0
    },
    treasures: {
        bottle: { star: 'none', transmute: false, chanceBonus: false, convertQuality: 'wgb' },
        mirror: { star: 'none', transmute: false, chanceBonus: false },
        chenZhu: { star: 'none', transmute: false, chanceBonus: false }
    },
    hualingtai: {
        quality: 'white',
        expLevel: '0',
        qualityLevel: '0',
        surgeLevel: '0',
        weeklyFruits: 0,
        expPerLevel4Pct: false,
        isMaxRealm: false
    },
    artifacts: {
        tunaEpiphanyEffect: 0,
        tunaDoubleProb: 0,
        tunaBonus: 0,
        stoneEffect: 0,
        stoneExtra: 0,
        stoneBonus: 0,
        subSpeed: 0,
        subAmplify: 0,
        gourdBase: 0,
        gourdCritProb: 0,
        gourdCritMult: 0
    }
};

// 讀取或寫入巢狀物件路徑的小工具（例如 'treasures.bottle.star'）
function getByPath(obj, path) {
    return path.split('.').reduce((acc, k) => (acc ? acc[k] : undefined), obj);
}

function setByPath(obj, path, value) {
    const keys = path.split('.');
    const last = keys.pop();
    const target = keys.reduce((acc, k) => (acc[k] ??= {}), obj);
    target[last] = value;
}

/** 產生各境界對應的階段選項 */
function getStageOptionsByRealm(realmId) {
    if (!realmId) {
        return [{ value: '', label: '—' }];
    }
    if (realmId === 'R0') {
        return [{ value: 'single', label: '無', labelKey: 'stage.single' }];
    }
    if (realmId === 'R1') {
        return Array.from({ length: 10 }, (_, i) => ({
            value: `layer_${i + 1}`,
            label: `${i + 1}層`,
            labelKey: `stage.layer_${i + 1}`
        }));
    }
    return [
        { value: 'early', label: '前期', labelKey: 'stage.early' },
        { value: 'mid', label: '中期', labelKey: 'stage.mid' },
        { value: 'late', label: '後期', labelKey: 'stage.late' }
    ];
}

/** 動態更新指定階段 <select> 的選項，並確保 value 合法 */
function syncStageSelect(stageSelect, realmId, state, stagePath) {
    if (!stageSelect) return;

    const options = getStageOptionsByRealm(realmId);
    stageSelect.textContent = '';

    for (const opt of options) {
        const optionEl = document.createElement('option');
        optionEl.value = opt.value;
        if (opt.labelKey) {
            optionEl.dataset.i18n = opt.labelKey;
            const translated = t(opt.labelKey);
            optionEl.textContent = translated !== opt.labelKey ? translated : opt.label;
        } else {
            optionEl.textContent = opt.label;
        }
        stageSelect.appendChild(optionEl);
    }

    // 若目前的 stage 值不在新境界的合法選項內，自動切到第一個選項
    const currentVal = getByPath(state, stagePath);
    const isValid = options.some((o) => o.value === currentVal);
    const nextVal = isValid ? currentVal : options[0].value;

    stageSelect.value = nextVal;
    setByPath(state, stagePath, nextVal);
}

/** 1. 把 state 裡的數值還原到畫面上所有 input / select */
function hydrateInputs(container, state) {
    container.querySelectorAll('[data-bind], [data-bind-pct], [data-bind-bool]').forEach((el) => {
        const path = el.dataset.bind || el.dataset.bindPct || el.dataset.bindBool;
        const val = getByPath(state, path);
        if (val === undefined || val === null) return;

        if (el.dataset.bindBool !== undefined) {
            el.checked = Boolean(val);
        } else if (el.dataset.bindPct !== undefined) {
            // 內部存小數（如 0.14），畫面顯示百分比（14）
            el.value = Number((val * 100).toFixed(4));
        } else {
            el.value = val;
        }
    });
}

/** 2. 監聽輸入變動 → 更新 state → 寫入 localStorage → 重算 */
function bindInputs(container, state, onUpdate) {
    let saveTimer = null;

    container.addEventListener('input', (e) => {
        const el = e.target;
        const path = el.dataset.bind || el.dataset.bindPct || el.dataset.bindBool;
        if (!path) return;

        let value;
        if (el.dataset.bindBool !== undefined) {
            value = el.checked;
        } else if (el.dataset.bindPct !== undefined) {
            value = (parseFloat(el.value) || 0) / 100;
        } else if (el.type === 'number') {
            value = el.value === '' ? 0 : parseFloat(el.value);
        } else {
            value = el.value;
        }

        setByPath(state, path, value);

        // 防抖（300ms）：避免連續打字時頻繁寫入 localStorage
        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => {
            saveData(STORAGE_SCOPE, STORAGE_KEY, state);
        }, 300);

        onUpdate(state);
    });

    // select / checkbox 在部分瀏覽器只會觸發 change，這裡也保險綁定
    container.addEventListener('change', (e) => {
        if (e.target.tagName === 'SELECT' || e.target.type === 'checkbox') {
            e.target.dispatchEvent(new Event('input', { bubbles: true }));
        }
    });
}

/** 讀取 realms.json，並在最前面加上空的未選擇項目 */
async function getRealmOptions() {
    const res = await fetch('./shared/data/realms.json');
    if (!res.ok) {
        throw new Error(`無法載入 realms.json (HTTP ${res.status})`);
    }
    const realms = await res.json();

    return [
        // ★ 新增的空選項（不放進 realm.* 字典）
        { value: '', label: '— 未選擇 —', labelKey: 'common.unselected' },
        ...realms
            .filter((r) => r.enabled !== false)
            .map((r) => ({
                value: r.id,
                label: r.id,
                labelKey: `realm.${r.id}`
            }))
    ];
}

function recalculate(state) {
    // TODO: 之後串接 ./calculator.js
    console.log('目前 state:', state);
}

export async function mount(container, params) {
    const savedState = loadData(STORAGE_SCOPE, STORAGE_KEY, null);
    const state = savedState ? { ...DEFAULT_STATE, ...savedState } : structuredClone(DEFAULT_STATE);

    const realmOptions = await getRealmOptions();
    const sectionsRoot = container.querySelector('#cultivation-sections');
    renderCultivationSections(sectionsRoot, realmOptions);

    // 1. 定義所有成對的「境界」與「階段」路徑
    const realmStagePairs = [
        { realmId: 'target-realm', realmPath: 'target.realm', stageId: 'target-stage', stagePath: 'target.stage' },
        { realmId: 'dir-main-realm', realmPath: 'directions.main.realm', stageId: 'dir-main-stage', stagePath: 'directions.main.stage' },
        { realmId: 'dir-sub-realm', realmPath: 'directions.sub.realm', stageId: 'dir-sub-stage', stagePath: 'directions.sub.stage' },
        { realmId: 'dir-third-realm', realmPath: 'directions.third.realm', stageId: 'dir-third-stage', stagePath: 'directions.third.stage' },
        { realmId: 'dir-fourth-realm', realmPath: 'directions.fourth.realm', stageId: 'dir-fourth-stage', stagePath: 'directions.fourth.stage' }
    ];

    // 2. ★ 先根據 state 裡存的境界，建立對應的階段 <option>（練氣就會直接長出 1~10 層）
    realmStagePairs.forEach(({ realmPath, stageId, stagePath }) => {
        const stageEl = container.querySelector(`#${stageId}`);
        const savedRealm = getByPath(state, realmPath);
        syncStageSelect(stageEl, savedRealm, state, stagePath);
    });

    // 3. 套用三語翻譯
    applyTranslations(container);

    // 4. ★ 最後才把所有存檔值（包含境界與剛剛建好的階段選項）填回畫面
    hydrateInputs(container, state);

    // 5. 綁定境界切換時的連動監聽
    realmStagePairs.forEach(({ realmId, stageId, stagePath }) => {
        const realmEl = container.querySelector(`#${realmId}`);
        const stageEl = container.querySelector(`#${stageId}`);
        if (!realmEl || !stageEl) return;

        realmEl.addEventListener('change', () => {
            syncStageSelect(stageEl, realmEl.value, state, stagePath);
            saveData(STORAGE_SCOPE, STORAGE_KEY, state);
            recalculate(state);
        });
    });

    bindInputs(container, state, (currentState) => {
        recalculate(currentState);
    });

    recalculate(state);
}