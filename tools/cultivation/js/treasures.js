// tools/cultivation/js/treasures.js

/**
 * 解析單一至寶的星數與幻化效果（覆蓋與累加規則統一處理）
 */
export function parseTreasureEffects(treasureDef, star, hasTransmute) {
    const result = {
        effect: 0,
        noCost: 0,
        outputDist: null,
        costCut: 0,
        cycles: 0
    };

    if (star === 'none' || star === null || star === undefined) {
        return result;
    }

    const starNum = Math.min(Number(star), treasureDef.maxStar);
    const starsMap = treasureDef.stars || {};

    for (let s = 0; s <= starNum; s++) {
        const entry = starsMap[String(s)];
        if (!entry) continue;

        // 覆蓋類效果
        if (entry.effect !== undefined) result.effect = entry.effect;
        if (entry.noCost !== undefined) result.noCost = entry.noCost;
        if (entry.output !== undefined) result.outputDist = entry.output;

        // 累加類效果
        if (entry.costCut !== undefined) result.costCut += entry.costCut;
        if (entry.cycles !== undefined) result.cycles += entry.cycles;
    }

    if (hasTransmute && treasureDef.transmute) {
        if (treasureDef.transmute.effect !== undefined) {
            result.effect += treasureDef.transmute.effect;
        }
        if (treasureDef.transmute.costCut !== undefined) {
            result.costCut += treasureDef.transmute.costCut;
        }
    }

    return result;
}

/**
 * 計算每日至寶產出（紅丹期望顆數與逆塵珠每日修為）
 */
export function calculateTreasures(state, treasuresData, baseAura, baseAbsorption) {
    const { daoYearsPerDay, dailyChanceBonus } = treasuresData.constants;

    const getDailyEnergy = (star, hasChance) => {
        if (star === 'none') return 0;
        const perDaoYear = treasuresData.recovery[String(star)] || 0;
        return perDaoYear * daoYearsPerDay + (hasChance ? dailyChanceBonus : 0);
    };

    // 1. 星海瓶（轉化紅丹）
    const bottleState = state.treasures.bottle;
    const bottleEnergy = getDailyEnergy(bottleState.star, bottleState.chanceBonus);
    const bottleDef = treasuresData.items.bottle;
    const bottleEff = parseTreasureEffects(bottleDef, bottleState.star, bottleState.transmute);
    const bottleBaseCost = bottleDef.cost[bottleState.convertQuality] ?? bottleDef.cost.wgb;
    const bottleActualCost = bottleBaseCost * (1 - bottleEff.noCost);
    const bottleRedPills =
        bottleState.star === 'none' || bottleActualCost <= 0 ? 0 : bottleEnergy / bottleActualCost;

    // 2. 雙星鏡（複製紅丹）
    const mirrorState = state.treasures.mirror;
    const mirrorEnergy = getDailyEnergy(mirrorState.star, mirrorState.chanceBonus);
    const mirrorDef = treasuresData.items.mirror;
    const mirrorEff = parseTreasureEffects(mirrorDef, mirrorState.star, mirrorState.transmute);
    const mirrorActualCost = mirrorDef.cost * (1 - mirrorEff.costCut);

    let mirrorExpectedMult = 1;
    if (mirrorEff.outputDist) {
        mirrorExpectedMult = Object.entries(mirrorEff.outputDist).reduce(
            (sum, [count, prob]) => sum + Number(count) * prob,
            0
        );
    }
    const mirrorRedPills =
        mirrorState.star === 'none' || mirrorActualCost <= 0
            ? 0
            : (mirrorEnergy / mirrorActualCost) * mirrorExpectedMult;

    // 3. 逆塵珠（固定作用於輔修，套用輔修獨立倍率）
    const chenState = state.treasures.chenZhu;
    const chenEnergy = getDailyEnergy(chenState.star, chenState.chanceBonus);
    const chenDef = treasuresData.items.chenZhu;
    const chenEff = parseTreasureEffects(chenDef, chenState.star, chenState.transmute);
    const chenActualCost = chenDef.cost * (1 - chenEff.costCut);
    const chenCycles = chenDef.baseCycles * (1 + chenEff.cycles);

    const subIndSpeed = state.artifacts.subIndSpeed || 0;
    const subIndAmp = state.artifacts.subIndAmp || 0;
    const chenZhuExp =
        chenState.star === 'none' || chenActualCost <= 0
            ? 0
            : (chenEnergy / chenActualCost) *
            chenCycles *
            baseAura *
            baseAbsorption *
            (1 + subIndSpeed) *
            (1 + subIndAmp);

    return {
        bottleEnergy,
        bottleActualCost,
        bottleRedPills,
        bottleEffectBonus: bottleEff.effect,
        mirrorEnergy,
        mirrorActualCost,
        mirrorExpectedMult,
        mirrorRedPills,
        totalRedPillsDaily: bottleRedPills + mirrorRedPills,
        chenEnergy,
        chenActualCost,
        chenZhuExp
    };
}