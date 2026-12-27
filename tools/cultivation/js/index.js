// tools/cultivation/js/index.js
import { applyTranslations, t } from '../../../shared/js/i18n.js';
import { createProfileStore } from '../../../shared/js/profile-store.js';
import { fmtNum, getByPath, setByPath } from '../../../shared/js/utils.js';
import { renderCultivationSections } from './sections.js';
import { loadAllData, calculateAll, findStage, getLayerFromPercent } from './calculator.js';
import { getRealmOptions, getStageOptionsByRealm } from './data-loader.js';
import { APP_CONFIG } from '../../../shared/js/config.js';
import {
    buildShareUrl,
    readShareDataFromUrl,
    clearShareParamsFromUrl,
    copyToClipboard
} from '../../../shared/js/share.js';

const STORAGE_SCOPE = 'cultivation';

// 用來在 unmount() 時清除事件監聽，避免切換工具後重複觸發
let langChangeHandler = null;
let mountAbortController = null;

const DEFAULT_STATE = {
    forecastMode: 'target', // 'target' (目標倒數) | 'days' (指定天數)
    target: {
        calcDirection: 'main',
        realm: '', // 依你 realms.json 的實際 ID 調整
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
        panguTree: 0,
        countBlue: 0,
        countPurple: 0,
        countTechnique: 0,
        countFriend: 0,
        countPanguTree: 0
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
        mode: 'eat', // 'eat' (有就吃) | 'save' (存著)
        weeklyCount: 0
    }
};

/** 將新方案的資料原地覆蓋進同一個 state 物件（不破壞事件監聽器的參考） */
function replaceState(target, next) {
    for (const key of Object.keys(target)) {
        delete target[key];
    }
    Object.assign(target, structuredClone({ ...DEFAULT_STATE, ...next }));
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
 * 更新 01～08 折疊區塊右側的摘要資訊與重數預判
 * @param {HTMLElement} container
 * @param {object} state
 * @param {object} res - 由 calculator.js 算出的結果物件
 */
function updateSectionMetas(container, state, res = {}, data = {}) {
    // 01：計算方向、目標境界、目標階段、目標修為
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
        ['main', 'sub', 'third', 'fourth'].forEach((dk) => {
            const badge = container.querySelector(`#dir-${dk}-layer`);
            if (!badge) return;

            const info = state.directions?.[dk];
            // 未選擇、凡人(R0)、練氣(R1) 皆不顯示重數
            if (!info?.realm || !info?.stage || info.realm === 'R0' || info.realm === 'R1') {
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
        (Number(state.tuna?.countFriend) || 0) +
        (Number(state.tuna?.countPanguTree) || 0);

    const tunaCountBadge = container.querySelector('#tuna-total-count');
    if (tunaCountBadge) {
        tunaCountBadge.textContent = t('tuna.totalCount_fmt', { n: tunaTotalCount });
    }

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
            const hideLayer = pDays.realmId === 'R0' || pDays.realmId === 'R1';
            const layerText =
                !hideLayer && pDays.layer && pDays.layer !== 'full'
                    ? ` ${t('common.layer_fmt', { n: pDays.layer })}`
                    : '';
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
            if (forecastSubEl) {
                forecastSubEl.textContent = t('kpi.overflow_exp', {
                    val: fmtNum(Math.abs(pTarget.remainingExp || 0))
                });
            }
        } else {
            if (forecastValEl) forecastValEl.textContent = '--';
            if (forecastSubEl) {
                forecastSubEl.textContent = pTarget.status ? t(`status.${pTarget.status}`) : t('kpi.need_daily');
            }
        }
    }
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

/** 把 state 裡的數值還原到畫面上所有 input / select */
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

/** 監聽輸入變動 → 更新 state → 透過 onSave 存檔 → 重算 */
function bindInputs(container, state, onSave, onUpdate, signal) {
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
            onSave();
        }, 300);

        onUpdate(state);
    }, { signal });

    container.addEventListener('change', (e) => {
        const el = e.target;
        if (el.tagName === 'SELECT' || el.type === 'checkbox') {
            if (el.id && el.id.endsWith('-realm')) return;
            el.dispatchEvent(new Event('input', { bubbles: true }));
        }
    }, { signal });
}

function recalculate(container, state, data) {
    const res = calculateAll(state, data);
    updateKpiCards(container, state, res);
    updateSectionMetas(container, state, res, data);
}

export async function mount(container, params) {
    unmount();

    const versionEl = document.querySelector('#tool-version');
    if (versionEl) {
        versionEl.textContent = APP_CONFIG.toolVersions.cultivation;
    }

    mountAbortController = new AbortController();
    const { signal } = mountAbortController;

    const profileStore = createProfileStore({
        scope: STORAGE_SCOPE,
        defaultState: DEFAULT_STATE,
        defaultName: t('profile.default_name') || '主方案'
    });

    // 檢查網址是否帶有分享資料（?tool=cultivation&data=...）
    const shared = readShareDataFromUrl();
    if (shared) {
        const importName = shared.name || t('profile.shared_default_name') || '分享方案';
        if (confirm(t('profile.confirm_import_shared', { name: importName }))) {
            // 加上 false：不覆蓋原本啟用中的最後一個方案，直接另存為新方案
            profileStore.add(importName, shared.state, false);
        }
        // 不論是否匯入，都清掉網址上的 data 參數，避免重新整理重複跳出提示
        clearShareParamsFromUrl();
    }

    // 固定使用同一個 state 物件參考，切換方案時透過 replaceState() 原地更新
    const state = profileStore.getActiveState();
    const profileSelect = container.querySelector('#profile-select');
    profileStore.renderSelect(profileSelect);

    const realmOptions = await getRealmOptions();
    const sectionsRoot = container.querySelector('#cultivation-sections');
    renderCultivationSections(sectionsRoot, realmOptions);

    const data = await loadAllData();

    // 定義所有成對的「境界」與「階段」路徑
    const realmStagePairs = [
        { realm: 'target-realm', realmPath: 'target.realm', stage: 'target-stage', stagePath: 'target.stage' },
        { realm: 'dir-main-realm', realmPath: 'directions.main.realm', stage: 'dir-main-stage', stagePath: 'directions.main.stage' },
        { realm: 'dir-sub-realm', realmPath: 'directions.sub.realm', stage: 'dir-sub-stage', stagePath: 'directions.sub.stage' },
        { realm: 'dir-third-realm', realmPath: 'directions.third.realm', stage: 'dir-third-stage', stagePath: 'directions.third.stage' },
        { realm: 'dir-fourth-realm', realmPath: 'directions.fourth.realm', stage: 'dir-fourth-stage', stagePath: 'directions.fourth.stage' }
    ];

    const applyStateToUI = () => {
        realmStagePairs.forEach(({ realmPath, stage, stagePath }) => {
            const stageEl = container.querySelector(`#${stage}`);
            syncStageSelect(stageEl, getByPath(state, realmPath), state, stagePath);
        });
        hydrateInputs(container, state);
        const modeSelect = container.querySelector('#kpi-mode-select');
        if (modeSelect) modeSelect.value = state.forecastMode || 'target';
        recalculate(container, state, data);
    };

    // 切換方案
    profileSelect?.addEventListener('change', () => {
        const nextState = profileStore.switchTo(profileSelect.value, state);
        if (!nextState) return;
        replaceState(state, nextState);
        applyStateToUI();
    }, { signal });

    // 新增方案
    container.querySelector('#btn-profile-add')?.addEventListener('click', () => {
        const name = prompt(t('profile.prompt_add'));
        if (!profileStore.add(name, state)) return;
        profileStore.renderSelect(profileSelect);
        applyStateToUI();
    }, { signal });

    // 改名
    container.querySelector('#btn-profile-rename')?.addEventListener('click', () => {
        const current = profileStore.activeItem;
        if (!current) return;
        const name = prompt(t('profile.prompt_rename'), current.name);
        if (!profileStore.rename(name)) return;
        profileStore.renderSelect(profileSelect);
    }, { signal });

    // 刪除
    container.querySelector('#btn-profile-delete')?.addEventListener('click', () => {
        if (profileStore.count <= 1) {
            alert(t('profile.cannot_delete_last'));
            return;
        }
        const current = profileStore.activeItem;
        if (!confirm(t('profile.confirm_delete', { name: current.name }))) return;
        const nextState = profileStore.removeActive();
        if (!nextState) return;
        replaceState(state, nextState);
        profileStore.renderSelect(profileSelect);
        applyStateToUI();
    }, { signal });

    // 分享當前方案（產生網址並複製到剪貼簿）
    container.querySelector('#btn-profile-share')?.addEventListener('click', async () => {
        const current = profileStore.activeItem;
        const url = buildShareUrl({
            tool: STORAGE_SCOPE,
            state,
            name: current?.name || ''
        });
        const ok = await copyToClipboard(url);
        if (ok) {
            alert(t('profile.share_copied'));
        } else {
            prompt(t('profile.share_copy_failed', { url }), url);
        }
    }, { signal });

    // 初始化階段選單、翻譯與表單數值
    realmStagePairs.forEach(({ realmPath, stage, stagePath }) => {
        const stageEl = container.querySelector(`#${stage}`);
        const savedRealm = getByPath(state, realmPath);
        syncStageSelect(stageEl, savedRealm, state, stagePath);
    });

    // 套用三語翻譯
    applyTranslations(container);

    // 最後才把所有存檔值（包含境界與剛剛建好的階段選項）填回畫面
    hydrateInputs(container, state);

    // 綁定境界切換時的連動監聽
    realmStagePairs.forEach(({ realm, stage, stagePath }) => {
        const realmEl = container.querySelector(`#${realm}`);
        const stageEl = container.querySelector(`#${stage}`);
        if (!realmEl || !stageEl) return;

        realmEl.addEventListener('change', () => {
            syncStageSelect(stageEl, realmEl.value, state, stagePath);
            profileStore.saveActive(state);
            recalculate(container, state, data);
        }, { signal });
    });

    const modeSelect = container.querySelector('#kpi-mode-select');
    if (modeSelect) {
        modeSelect.value = state.forecastMode || 'target';
        modeSelect.addEventListener('change', () => {
            state.forecastMode = modeSelect.value;
            profileStore.saveActive(state);
            recalculate(container, state, data);
        }, { signal });
    }

    langChangeHandler = () => {
        recalculate(container, state, data);
    };
    window.addEventListener('om:lang-change', langChangeHandler);

    bindInputs(
        container,
        state,
        () => profileStore.saveActive(state),
        (currentState) => recalculate(container, currentState, data),
        signal
    );

    recalculate(container, state, data);
}

/** 供 router.js 切換工具時清理所有事件監聽器 */
export function unmount() {
    if (mountAbortController) {
        mountAbortController.abort();
        mountAbortController = null;
    }
    if (langChangeHandler) {
        window.removeEventListener('om:lang-change', langChangeHandler);
        langChangeHandler = null;
    }
    const versionEl = document.querySelector('#tool-version');
    if (versionEl) versionEl.textContent = '';
}