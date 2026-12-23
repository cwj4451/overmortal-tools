// tools/cultivation/js/index.js
import { applyTranslations, t, getCurrentLang } from '../../../shared/js/i18n.js'; import { saveData, loadData } from '../../../shared/js/storage.js';
import { renderCultivationSections } from './sections.js';
import { loadAllData, calculateAll, findStage, getLayerFromPercent } from './calculator.js';


const STORAGE_SCOPE = 'cultivation';
const STORAGE_KEY = 'state';

const DEFAULT_STATE = {
    forecastMode: 'target', // 'target' (目標倒數) | 'days' (指定天數)
    target: {
        calcDirection: 'main',
        realm: '',        // 依你 realms.json 的實際 ID 調整
        stage: '',
        percent: 0,
        calcDays: 30
    },
    directions: {
        main: { realm: '', stage: '', percent: 0 },
        sub: { realm: '', stage: '', percent: 0 },
        third: { realm: '', stage: '', percent: 0 },
        fourth: { realm: '', stage: '', percent: 0 }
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
        rift: 0,
        countBlue: 0,
        countPurple: 0,
        countTechnique: 0,
        countFriend: 0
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
        expPerLevel4Pct: false,
        isMaxRealm: false
    },
    allocation: {
        afk: 'main',
        pills: 'main',
        tuna: 'main',
        naLingShi: 'main',
        redPill: 'main',
        wanYao: 'main'
    },
    bag: {
        redPills: 0,
        wanYaoFruits: 0
    },
    artifacts: {
        // 吐納
        tunaEpiphanyEffect: 0,
        tunaDoubleProb: 0,
        tunaBonus: 0,
        // 納靈石
        stoneAuraEffect: 0,
        stoneExtraYield: 0,
        stoneExtraSpeed: 0,
        // 輔修獨立修練
        subIndSpeed: 0,
        subIndAmp: 0,
        // 福澤葫蘆
        fuzeExtraBase: 0,
        fuzeAmp: 0,
        fuzeCritProb: 0
    },
    wanYao: {
        mode: 'eat',        // 'eat' (有就吃) | 'save' (存著)
        weeklyCount: 0
    },
};

/** 依語系格式化數字：英文用 K/M/B，中文用 萬/億 */
/** 數字簡短格式化（例如 1,520,467 或 1.52億 / 3.05萬，依喜好調整） */
function fmtNum(val) {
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

/** 安全更新指定 #meta-* 元素的文字 */
function setMeta(container, id, text) {
    const el = container.querySelector(`#${id}`);
    if (el) el.textContent = text;
}

/** 取得 parts 內某項目的每日總產出（不論分配給主修或輔修） */
function partTotal(parts, key) {
    const p = parts?.[key];
    if (!p) return 0;
    return (Number(p.main) || 0) + (Number(p.sub) || 0);
}


/**
 * 更新 01、03～08 折疊區塊右側的摘要資訊
 * @param {HTMLElement} container
 * @param {object} state
 * @param {object} res - 由 calculator.js 算出的結果物件
 */
function updateSectionMetas(container, state, res = {}, data = {}) {
    // 01：計算方向、目標境界、目標階段、目標修為（只讀新鍵名 state.target.*）
    const dirKey = state.target?.calcDirection || 'main';
    const dirText = t(`dir.${dirKey}`);
    const realm = state.target?.realm || '';
    const stage = state.target?.stage || '';
    const realmText = realm ? t(`realm.${realm}`) : t('common.unselected');
    const stageText = stage && stage !== 'single' ? t(`stage.${stage}`) : '';
    const pctText = `${Number(((state.target?.percent || 0) * 100).toFixed(1))}%`;
    setMeta(container, 'meta-target', [dirText, realmText, stageText, pctText].filter(Boolean).join(' · '));

    const parts = res.error || !res.parts ? null : res.parts;
    const get = (key) => fmtNum(parts ? partTotal(parts, key) : 0);

    // 02：更新四個修練方向的「重數預判」
    const { realms, realmStages } = data || {};
    if (realms && realmStages) {
        ['main', 'sub', 'third', 'fourth'].forEach((dirKey) => {
            const badge = container.querySelector(`#dir-${dirKey}-layer`);
            if (!badge) return;

            const info = state.directions?.[dirKey];
            // 境界或階段任一未選擇，直接隱藏不顯示文字
            if (!info?.realm || !info?.stage) {
                badge.hidden = true;
                badge.textContent = '';
                return;
            }

            const lookup = findStage(realms, info.realm, info.stage);
            if (!lookup || lookup.disabled || !lookup.stage) {
                badge.hidden = true;
                badge.textContent = '';
                return;
            }

            const layerRes = getLayerFromPercent(
                Number(info.percent) || 0,
                lookup.stage.stageProfile,
                realmStages
            );

            if (layerRes.layer === 'full') {
                badge.hidden = false;
                badge.textContent = t('status.full_layer');
            } else if (layerRes.layer) {
                badge.hidden = false;
                badge.textContent = t('common.layer_fmt', { n: layerRes.layer });
            } else {
                badge.hidden = true;
                badge.textContent = '';
            }
        });
    }

    // 03：洞府（掛機修為 + 納靈石修為）
    setMeta(container, 'meta-cave', t('meta.cave', { afk: get('afk'), stone: get('naLingShi') }));

    // 04：吐納（單次期望修為 + 每日總期望修為）
    const tunaDaily = parts ? partTotal(parts, 'tuna') : 0;
    const tunaTotalCount =
        10 +
        (Number(state.tuna?.countBlue) || 0) +
        (Number(state.tuna?.countPurple) || 0) +
        (Number(state.tuna?.countTechnique) || 0) +
        (Number(state.tuna?.countFriend) || 0);
    const tunaSingle =
        res.tuna?.expectedPerTry ??
        res.tuna?.singleExpected ??
        (tunaTotalCount > 0 ? tunaDaily / tunaTotalCount : 0);

    setMeta(
        container,
        'meta-tuna',
        t('meta.tuna', {
            single: fmtNum(tunaSingle),
            daily: fmtNum(tunaDaily)
        })
    );

    // 05：丹藥
    setMeta(container, 'meta-pills', t('meta.pills', { val: get('pills') }));
    const pillBadge = container.querySelector('#pill-count-badge');
    if (pillBadge) {
        const limit = Number(state.pills?.totalLimit) || 0;
        const used =
            (Number(state.pills?.countBlue) || 0) +
            (Number(state.pills?.countPurple) || 0) +
            (Number(state.pills?.countGold) || 0);
        const diff = limit - used;

        if (limit === 0 && used === 0) {
            pillBadge.hidden = true;
        } else if (diff < 0) {
            pillBadge.hidden = false;
            pillBadge.className = 'text-badge badge-danger';
            pillBadge.textContent = t('pills.warn_overflow', { n: Math.abs(diff) });
        } else if (diff > 0) {
            pillBadge.hidden = false;
            pillBadge.className = 'text-badge badge-warn';
            pillBadge.textContent = t('pills.warn_missing', { n: diff });
        } else {
            pillBadge.hidden = false;
            pillBadge.className = 'text-badge badge-ok';
            pillBadge.textContent = t('pills.count_exact');
        }
    }

    // 06：至寶（紅丹修為 + 每日顆數、逆塵珠修為）
    const redPillCount = Number(res.treasures?.totalRedPillsDaily ?? 0).toFixed(1);
    setMeta(
        container,
        'meta-treasures',
        t('meta.treasures', {
            red: get('redPill'),
            count: redPillCount,
            bead: get('chenZhu')
        })
    );

    // 07：化靈台（依萬妖果使用方式切換顯示）
    const wanYaoSingle = res.hualingtai?.expectedExpPerFruit ?? 0;
    if (state.wanYao?.mode === 'eat') {
        const wanYaoDaily = parts ? partTotal(parts, 'wanYao') : 0;
        setMeta(
            container,
            'meta-hualingtai',
            t('meta.hualingtai_eat', { single: fmtNum(wanYaoSingle), daily: fmtNum(wanYaoDaily) })
        );
    } else {
        setMeta(
            container,
            'meta-hualingtai',
            t('meta.hualingtai_save', { single: fmtNum(wanYaoSingle) })
        );
    }

    // 08：崑崙古寶（輔修被動：輔修獨立修練 + 福澤葫蘆）
    const subPassive = parts ? partTotal(parts, 'subInd') + partTotal(parts, 'fuze') : 0;
    setMeta(container, 'meta-artifacts', t('meta.artifacts', { val: fmtNum(subPassive) }));
}

/** 更新頂部 2 張 KPI 摘要卡（每日總修為 + 進度預估） */
function updateKpiCards(container, state, res = {}) {
    const dirKey = state.target?.calcDirection || 'main';
    const dirBadge = container.querySelector('#kpi-dir-badge');
    if (dirBadge) dirBadge.textContent = t(`dir.${dirKey}`);

    const dailyValEl = container.querySelector('#kpi-daily-value');
    const dailySubEl = container.querySelector('#kpi-daily-sub');
    const forecastValEl = container.querySelector('#kpi-forecast-value');
    const forecastSubEl = container.querySelector('#kpi-forecast-sub');

    if (!res || res.error) {
        if (dailyValEl) dailyValEl.textContent = '0';
        if (dailySubEl) dailySubEl.textContent = res?.error ? t(res.error) : '--';
        if (forecastValEl) forecastValEl.textContent = '--';
        if (forecastSubEl) forecastSubEl.textContent = '--';
        return;
    }

    // 1. 每日總修為（主計算方向）
    const dailyTotal = Number(res.mainDailyTotal) || 0;
    const dailyPctRaw = Number(res.mainDailyPercent) || 0;
    // 若 calculator.js 回傳小數比例（0~1），乘 100 轉為百分比
    const dailyPct = dailyPctRaw <= 10 ? dailyPctRaw * 100 : dailyPctRaw;

    if (dailyValEl) dailyValEl.textContent = `${fmtNum(dailyTotal)} / ${t('common.day_short')}`;
    if (dailySubEl) {
        dailySubEl.textContent = t('kpi.daily_pct_fmt', { pct: dailyPct.toFixed(2) });
    }

    // 2. 進度預估（依右上角下拉選單切換模式）
    const mode = state.forecastMode || 'target';

    if (mode === 'days') {
        // 模式 B：指定天數推演
        const calcDays = Number(state.target?.calcDays) || 0;
        const pDays = res.predictionDays;
        if (pDays?.realmId) {
            const rName = t(`realm.${pDays.realmId}`);
            const sName = pDays.stageId && pDays.stageId !== 'single' ? t(`stage.${pDays.stageId}`) : '';
            const layerText = pDays.layer && pDays.layer !== 'full' ? ` ${t('common.layer_fmt', { n: pDays.layer })}` : '';
            const pctStr = `${(Number(pDays.percent || 0) * 100).toFixed(2)}%`;

            if (forecastValEl) {
                forecastValEl.textContent = [rName, sName].filter(Boolean).join(' ') + layerText;
            }
            if (forecastSubEl) {
                forecastSubEl.textContent = t('kpi.days_forecast', {
                    days: calcDays,
                    pct: pctStr
                });
            }
        } else {
            if (forecastValEl) forecastValEl.textContent = '--';
            if (forecastSubEl) forecastSubEl.textContent = '--';
        }
    } else {
        // 模式 A：目標倒數
        const pTarget = res.predictionTarget || {};
        if (pTarget.status === 'ok') {
            if (forecastValEl) {
                forecastValEl.textContent = t('common.time_format', {
                    days: pTarget.days ?? 0,
                    hours: pTarget.hours ?? 0
                });
            }
            let sub = t('kpi.need_exp', { val: fmtNum(pTarget.remainingExp || 0) });
            if (state.wanYao?.mode === 'save' && (Number(pTarget.savedFruits) || 0) > 0) {
                sub += ` · ${t('kpi.saved_fruits', { n: pTarget.savedFruits })}`;
            }
            if (forecastSubEl) forecastSubEl.textContent = sub;
        } else if (pTarget.status === 'overflow' || (pTarget.remainingExp !== undefined && pTarget.remainingExp <= 0)) {
            if (forecastValEl) forecastValEl.textContent = t('status.reached');
            if (forecastSubEl) forecastSubEl.textContent = t('kpi.overflow_exp', { val: fmtNum(Math.abs(pTarget.remainingExp || 0)) });
        } else {
            if (forecastValEl) forecastValEl.textContent = '--';
            if (forecastSubEl) forecastSubEl.textContent = pTarget.status ? t(`status.${pTarget.status}`) : t('kpi.need_daily');
        }
    }
}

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
function getStageOptionsByRealm(realm) {
    if (!realm) {
        return [{ value: '', label: '—' }];
    }
    if (realm === 'R0') {
        return [{ value: 'single', label: '無', labelKey: 'stage.single' }];
    }
    if (realm === 'R1') {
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
function syncStageSelect(stageSelect, realm, state, stagePath) {
    if (!stageSelect) return;

    const options = getStageOptionsByRealm(realm);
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
        // console.log(path, value)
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

function recalculate(container, state, data) {
    const res = calculateAll(state, data);
    updateKpiCards(container, state, res);
    updateSectionMetas(container, state, res, data);
}

export async function mount(container, params) {
    const savedState = loadData(STORAGE_SCOPE, STORAGE_KEY, null);
    const state = savedState ? { ...DEFAULT_STATE, ...savedState } : structuredClone(DEFAULT_STATE);

    const realmOptions = await getRealmOptions();
    const sectionsRoot = container.querySelector('#cultivation-sections');
    renderCultivationSections(sectionsRoot, realmOptions);

    const data = await loadAllData();

    // 1. 定義所有成對的「境界」與「階段」路徑
    const realmStagePairs = [
        { realm: 'target-realm', realmPath: 'target.realm', stage: 'target-stage', stagePath: 'target.stage' },
        { realm: 'dir-main-realm', realmPath: 'directions.main.realm', stage: 'dir-main-stage', stagePath: 'directions.main.stage' },
        { realm: 'dir-sub-realm', realmPath: 'directions.sub.realm', stage: 'dir-sub-stage', stagePath: 'directions.sub.stage' },
        { realm: 'dir-third-realm', realmPath: 'directions.third.realm', stage: 'dir-third-stage', stagePath: 'directions.third.stage' },
        { realm: 'dir-fourth-realm', realmPath: 'directions.fourth.realm', stage: 'dir-fourth-stage', stagePath: 'directions.fourth.stage' }
    ];

    // 2. 先根據 state 裡存的境界，建立對應的階段 <option>（練氣就會直接長出 1~10 層）
    realmStagePairs.forEach(({ realmPath, stage, stagePath }) => {
        const stageEl = container.querySelector(`#${stage}`);
        const savedRealm = getByPath(state, realmPath);
        syncStageSelect(stageEl, savedRealm, state, stagePath);
    });

    // 3. 套用三語翻譯
    applyTranslations(container);

    // 4. 最後才把所有存檔值（包含境界與剛剛建好的階段選項）填回畫面
    hydrateInputs(container, state);

    // 5. 綁定境界切換時的連動監聽
    realmStagePairs.forEach(({ realm, stage, stagePath }) => {
        const realmEl = container.querySelector(`#${realm}`);
        const stageEl = container.querySelector(`#${stage}`);
        if (!realmEl || !stageEl) return;

        realmEl.addEventListener('change', () => {
            syncStageSelect(stageEl, realmEl.value, state, stagePath);
            saveData(STORAGE_SCOPE, STORAGE_KEY, state);
            recalculate(container, state, data);
        });
    });

    const modeSelect = container.querySelector('#kpi-mode-select');
    if (modeSelect) {
        modeSelect.value = state.forecastMode || 'target';
        modeSelect.addEventListener('change', () => {
            state.forecastMode = modeSelect.value;
            saveData(STORAGE_SCOPE, STORAGE_KEY, state);
            recalculate(container, state, data);
        });
    }

    // 切換語言時，立刻重繪各區塊右側的動態摘要文字與數字單位（萬/億 ↔ K/M/B）
    const onLangChange = () => {
        recalculate(container, state, data);
    };
    window.addEventListener('om:lang-change', onLangChange);

    bindInputs(container, state, (currentState) => recalculate(container, currentState, data));

    recalculate(container, state, data)
}