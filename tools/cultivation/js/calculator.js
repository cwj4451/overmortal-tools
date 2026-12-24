// tools/cultivation/js/calculator.js
import { loadAllData, buildFlatStages, findStage, getLayerFromPercent } from './data-loader.js';
import { calculateTreasures } from './treasures.js';
import { calculateHualingtai } from './hualingtai.js';
import {
    calculateAfkAndStone,
    calculatePills,
    calculateTuna,
    calculateSubPassives
} from './daily-sources.js';
import { predictToTarget, predictAfterDays, calculateSandboxItem } from './predictor.js';

// 對外保留原本的匯出，方便 index.js 單一入口引入
export { loadAllData, buildFlatStages, findStage, getLayerFromPercent, calculateSandboxItem };

/**
 * 主計算函式：串接各模組並產出每日修為明細、雙向預測結果與防呆警告
 */
export function calculateAll(state, data) {
    const { realms, realmStages, treasures, hualingtai } = data;
    const flatStages = data.flatStages || buildFlatStages(realms);
    const warnings = [];

    const mainDir = state.target?.calcDirection || 'main';
    const mainInfo = state.directions?.[mainDir] || {};
    const subInfo = state.directions?.sub || {};
    const mainLookup = findStage(realms, mainInfo.realm, mainInfo.stage);
    const subLookup = findStage(realms, subInfo.realm, subInfo.stage);

    if (!mainLookup || mainLookup.disabled) {
        return { error: 'realm_disabled', warnings: ['realm_disabled'] };
    }

    // 1. 各項每日修為來源
    const { baseAura, baseAbsorption, afkDaily, stoneDaily } = calculateAfkAndStone(state);
    const { pillsDaily, warning: pillWarning } = calculatePills(state);
    if (pillWarning) warnings.push(pillWarning);

    const tunaDaily = calculateTuna(state, mainLookup.stage.tunaBase);
    const treasureRes = calculateTreasures(state, treasures, baseAura, baseAbsorption);

    const redPillExp = Number(state.pills?.expRed) || 0;
    const redPillDaily = treasureRes.totalRedPillsDaily * redPillExp;

    // 萬妖果每週收益僅除 7 一次（修正原 Excel 重複除 7 的誤差）
    const hualingtaiRes = calculateHualingtai(state, hualingtai, mainLookup.realm.wanYaoBase || 0);
    const weeklyFruitCount = Number(state.wanYao?.weeklyCount) || 0;
    const wanYaoDaily =
        state.wanYao?.mode === 'eat' ? (hualingtaiRes.expectedExpPerFruit * weeklyFruitCount) / 7 : 0;

    const { subIndDaily, fuzeDaily } = calculateSubPassives(
        state,
        afkDaily,
        mainLookup.realm.fuzeBase
    );

    // 2. 資源分配與每日總和（逆塵珠、輔修獨立、福澤葫蘆固定分流）
    const alloc = state.allocation || {};
    const isMainSub = mainDir === 'sub';
    const assign = (key, val) =>
        isMainSub || alloc[key] !== 'sub' ? { main: val, sub: 0 } : { main: 0, sub: val };

    const parts = {
        afk: assign('afk', afkDaily),
        pills: assign('pills', pillsDaily),
        tuna: assign('tuna', tunaDaily),
        naLingShi: assign('naLingShi', stoneDaily),
        redPill: assign('redPill', redPillDaily),
        wanYao: assign('wanYao', wanYaoDaily),
        chenZhu: isMainSub ? { main: treasureRes.chenZhuExp, sub: 0 } : { main: 0, sub: treasureRes.chenZhuExp },
        subInd: isMainSub ? { main: subIndDaily, sub: 0 } : { main: 0, sub: subIndDaily },
        fuze: isMainSub ? { main: fuzeDaily, sub: 0 } : { main: 0, sub: fuzeDaily }
    };

    const mainDailyTotal = Object.values(parts).reduce((s, p) => s + p.main, 0);
    const subDailyTotal = Object.values(parts).reduce((s, p) => s + p.sub, 0);

    // 3. 背包存貨折抵
    const bagExp =
        (Number(state.bag?.redPills) || 0) * redPillExp +
        (Number(state.bag?.wanYaoFruits) || 0) * hualingtaiRes.expectedExpPerFruit;

    // 4. 雙向預測
    const predictionTarget = predictToTarget(
        flatStages, mainInfo, state.target, bagExp,
        mainDailyTotal, subDailyTotal, subLookup, subInfo, state.wanYao
    );
    const predictionDays = predictAfterDays(
        flatStages, realmStages, mainInfo, Number(state.target?.calcDays) || 0,
        bagExp, mainDailyTotal, subDailyTotal, subLookup, subInfo
    );

    return {
        parts,
        mainDailyTotal,
        subDailyTotal,
        mainDailyPercent: mainLookup.stage.exp > 0 ? mainDailyTotal / mainLookup.stage.exp : 0,
        subDailyPercent:
            subLookup && !subLookup.disabled && subLookup.stage.exp > 0
                ? subDailyTotal / subLookup.stage.exp
                : 0,
        treasures: treasureRes,
        hualingtai: hualingtaiRes,
        bagExp,
        predictionTarget,
        predictionDays,
        warnings
    };
}