// tools/cultivation/js/predictor.js
import { getLayerFromPercent } from './data-loader.js';

/**
 * 預測模式 A：計算到達目標境界所需修為與時間
 */
export function predictToTarget(
    flatStages,
    currInfo,
    targetInfo,
    bagExp,
    mainDaily,
    subDaily,
    subLookup,
    subInfo,
    wanYaoState
) {
    const startIdx = flatStages.findIndex(
        (s) => s.realmId === currInfo.realm && s.stageId === currInfo.stage
    );
    const targetIdx = flatStages.findIndex(
        (s) => s.realmId === targetInfo.realm && s.stageId === targetInfo.stage
    );

    if (targetIdx === -1) return { status: 'target_disabled' };
    if (startIdx === -1 || targetIdx < startIdx) return { status: 'target_lower' };
    if (targetIdx === startIdx && targetInfo.percent <= currInfo.percent) {
        return { status: 'target_equal_or_lower' };
    }

    let requiredExp = 0;
    if (targetIdx === startIdx) {
        requiredExp = (targetInfo.percent - currInfo.percent) * flatStages[startIdx].exp;
    } else {
        requiredExp += (1 - currInfo.percent) * flatStages[startIdx].exp;
        for (let i = startIdx + 1; i < targetIdx; i++) {
            requiredExp += flatStages[i].exp;
        }
        requiredExp += targetInfo.percent * flatStages[targetIdx].exp;
    }

    const netRequired = requiredExp - bagExp;
    if (netRequired <= 0) {
        const overflowRatio = Math.abs(netRequired) / flatStages[targetIdx].exp;
        return { status: 'overflow', overflowRatio, remainingExp: 0, days: 0, hours: 0, savedFruits: 0 };
    }

    if (mainDaily <= 0) {
        return { status: 'no_daily_exp', remainingExp: netRequired };
    }

    const totalDaysFloat = netRequired / mainDaily;
    const days = Math.floor(totalDaysFloat);
    const hours = Math.floor((totalDaysFloat - days) * 24);

    const savedFruits =
        wanYaoState.mode === 'save'
            ? (Math.floor(days / 7) + (days % 7 >= 3 ? 1 : 0)) * (Number(wanYaoState.weeklyCount) || 0)
            : 0;

    const ceilDays = Math.ceil(totalDaysFloat);
    const subProgressPercent =
        subLookup && !subLookup.disabled && subLookup.stage.exp > 0
            ? (subInfo.percent || 0) + (ceilDays * subDaily) / subLookup.stage.exp
            : null;

    return {
        status: 'ok',
        remainingExp: netRequired,
        days,
        hours,
        savedFruits,
        subProgressPercent
    };
}

/**
 * 預測模式 B：推演指定 N 天後的境界與百分比
 */
export function predictAfterDays(
    flatStages,
    realmStages,
    currInfo,
    calcDays,
    bagExp,
    mainDaily,
    subDaily,
    subLookup,
    subInfo
) {
    let idx = flatStages.findIndex(
        (s) => s.realmId === currInfo.realm && s.stageId === currInfo.stage
    );
    if (idx === -1) {
        console.log('[days debug] 找不到境界', { currInfo });
        return null;
    }

    let expPool = (currInfo.percent || 0) * flatStages[idx].exp + bagExp + calcDays * mainDaily;

    while (idx < flatStages.length - 1 && expPool >= flatStages[idx].exp) {
        expPool -= flatStages[idx].exp;
        idx++;
    }

    const finalStage = flatStages[idx];
    const finalPercent = finalStage.exp > 0 ? expPool / finalStage.exp : 0;
    const layerInfo = getLayerFromPercent(finalPercent, finalStage.stageProfile, realmStages);

    const subProgressPercent =
        subLookup && !subLookup.disabled && subLookup.stage.exp > 0
            ? (subInfo.percent || 0) + (calcDays * subDaily) / subLookup.stage.exp
            : null;

    const result = {
        realmId: finalStage.realmId,
        stageId: finalStage.stageId,
        percent: finalPercent,
        layer: layerInfo.layer,
        subProgressPercent
    };
    console.log('[days debug] 計算結果', result);
    return result;
}

/**
 * 獨立沙盒試算：單次消耗紅丹或萬妖果（不影響主頁進度）
 */
export function calculateSandboxItem({ amount, expPerItem, realmExp, currentPercent }) {
    if (!realmExp || realmExp <= 0) return null;
    const gainPercent = ((Number(amount) || 0) * (Number(expPerItem) || 0)) / realmExp;
    return {
        gainPercent,
        totalPercent: (Number(currentPercent) || 0) + gainPercent
    };
}