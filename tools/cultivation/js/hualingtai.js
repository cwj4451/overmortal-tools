// tools/cultivation/js/hualingtai.js

/**
 * 計算化靈台出球機率、6 次保底靈湧期望值與單顆萬妖果期望修為
 */
export function calculateHualingtai(state, hualingtaiData, wanYaoBase) {
    const {
        qualities,
        tierStep,
        baseMultipliers,
        exp: expRules,
        quality: qRules,
        surge: sRules
    } = hualingtaiData;

    const hState = state.hualingtai;
    const expLv = Math.max(0, Math.min(hualingtaiData.maxLevel, Number(hState.expLevel) || 0));
    const qLv = Math.max(0, Math.min(hualingtaiData.maxLevel, Number(hState.qualityLevel) || 0));
    const sLv = Math.max(0, Math.min(hualingtaiData.maxLevel, Number(hState.surgeLevel) || 0));

    // 1. 出球品質機率計算
    const probs = {};
    for (const q of qualities) probs[q] = 0;

    if (probs[hState.platformQuality] !== undefined) {
        probs[hState.platformQuality] += qRules.platformBonus;
    }

    const qTierIdx = qLv === 0 ? 0 : Math.ceil(qLv / tierStep) - 1;
    if (qTierIdx > 0) {
        probs[qualities[qTierIdx]] += qRules.tierBonus;
    }

    if (qLv <= 10) {
        probs.green += qLv * qRules.earlyStep;
    } else {
        const mod = qLv % tierStep;
        const rate = qRules.mod5Rates[String(mod)];
        const prevQ = qualities[qTierIdx - 1];
        const currQ = qualities[qTierIdx];
        probs[currQ] += rate;
        probs[prevQ] += qRules.transferCap - rate;
    }

    const nonWhiteSum = qualities.slice(1).reduce((sum, q) => sum + probs[q], 0);
    probs.white = Math.max(0, 1 - nonWhiteSum);

    // 2. 升級-修為（達成永久保留 +20%）
    const perLevel = hState.expFourPercent ? expRules.perLevelEarly : expRules.perLevel;
    const levelBonus = expLv * perLevel;
    const realmMult = hState.isHighestRealm ? expRules.highestRealmMult : 1;

    const normalExpByQuality = {};
    qualities.forEach((q, idx) => {
        const tierBonus = idx > 0 && expLv > idx * tierStep ? expRules.tierBonus : 0;
        normalExpByQuality[q] =
            wanYaoBase * (1 + levelBonus + tierBonus) * baseMultipliers[q] * realmMult;
    });

    // 3. 升級-靈湧（6 次保底期望機率）
    const sTierIdx = sLv === 0 ? 0 : Math.ceil(sLv / tierStep) - 1;
    const sTierBonus = sRules.tierProbBonus[qualities[sTierIdx]] || 0;
    const singleSurgeProb = Math.min(1, sRules.baseProb + sTierBonus);
    const surgeMult = sRules.baseMult + sRules.perLevelMult * sLv;

    let expectedAttempts = 0;
    for (let k = 1; k < sRules.pityCount; k++) {
        expectedAttempts += k * Math.pow(1 - singleSurgeProb, k - 1) * singleSurgeProb;
    }
    expectedAttempts += sRules.pityCount * Math.pow(1 - singleSurgeProb, sRules.pityCount - 1);
    const expectedSurgeProb = expectedAttempts > 0 ? 1 / expectedAttempts : singleSurgeProb;

    // 4. 單顆萬妖果期望修為
    const avgNormalExp = qualities.reduce((sum, q) => sum + probs[q] * normalExpByQuality[q], 0);
    const expectedExpPerFruit =
        (1 - expectedSurgeProb) * avgNormalExp +
        expectedSurgeProb * avgNormalExp * surgeMult;

    return {
        probs,
        normalExpByQuality,
        singleSurgeProb,
        expectedSurgeProb,
        surgeMult,
        expectedExpPerFruit
    };
}