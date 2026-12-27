// tools/cultivation/js/daily-sources.js

const CYCLES_PER_MINUTE = 7.5;
const MINUTES_PER_DAY = 1440;
export const DAILY_CYCLES = CYCLES_PER_MINUTE * MINUTES_PER_DAY; // 10,800 周天

const NA_LING_SHI_BASE = Object.freeze({
    white: 0.1,
    green: 0.13,
    blue: 0.16,
    purple: 0.2,
    gold: 0.24,
    red: 0.28
});

const ENLIGHTEN_RATES = Object.freeze({
    noneBase: 0.6,
    doubleBase: 0.3,
    fiveProb: 0.08,
    tenProb: 0.02
});

export function calculateAfkAndStone(state) {
    const baseAura = Number(state.cave.aura) || 0;
    const baseAbsorption = Number(state.cave.rate) || 0;
    const extraAbsorption = Number(state.cave.extraRate) || 0;
    const cultivationSpeed = baseAura * (baseAbsorption + extraAbsorption);

    const afkDaily = cultivationSpeed * DAILY_CYCLES;

    const stoneBase = NA_LING_SHI_BASE[state.cave.stoneQuality] || 0;
    const stoneExtraSpeed = state.artifacts.stoneExtraSpeed || 0;
    const stoneExtraYield = state.artifacts.stoneExtraYield || 0;
    const stoneAuraEff = state.artifacts.stoneAuraEffect || 0;
    const stoneDaily =
        cultivationSpeed *
        (stoneBase + stoneExtraSpeed) *
        DAILY_CYCLES *
        (1 + stoneExtraYield) *
        (1 + stoneAuraEff);

    return { baseAura, baseAbsorption, afkDaily, stoneDaily };
}

export function calculatePills(state) {
    const pillTotal = Number(state.pills.totalLimit) || 0;
    const usedBlue = Number(state.pills.countBlue) || 0;
    const usedPurple = Number(state.pills.countPurple) || 0;
    const usedGold = Number(state.pills.countGold) || 0;
    const recoverCount = pillTotal - usedBlue - usedPurple - usedGold;

    const warning = recoverCount < 0 ? { code: 'pill_overflow', limit: pillTotal } : null;

    const pillsDaily =
        usedBlue * (Number(state.pills.expBlue) || 0) +
        usedPurple * (Number(state.pills.expPurple) || 0) +
        usedGold * (Number(state.pills.expGold) || 0) +
        Math.max(0, recoverCount) * (Number(state.pills.expBlue) || 0) * 0.7;

    return { pillsDaily, recoverCount, warning };
}

export function calculateTuna(state, tunaBase) {
    const tState = state.tuna || {};
    const tunaEffSum =
        (Number(tState.artifactBlue) || 0) +
        (Number(tState.artifactPurple) || 0) +
        (Number(tState.artifactGold) || 0) +
        (Number(tState.artifactRed) || 0) +
        (Number(tState.technique) || 0) +
        (Number(tState.friend) || 0) +
        (Number(tState.starMark) || 0) +
        (Number(tState.rift) || 0) +
        (Number(tState.panguTree) || 0);

    const tunaCount =
        10 +
        (Number(tState.countBlue) || 0) +
        (Number(tState.countPurple) || 0) +
        (Number(tState.countTechnique) || 0) +
        (Number(tState.countFriend) || 0) +
        (Number(tState.countPanguTree) || 0);

    const singleTunaExp = (tunaBase || 0) * (1 + tunaEffSum);

    const epiphanyEff = state.artifacts.tunaEpiphanyEffect || 0;
    const doubleProbBonus = state.artifacts.tunaDoubleProb || 0;
    const tunaFinalAmp = state.artifacts.tunaBonus || 0;

    const expectedEpiphany =
        (ENLIGHTEN_RATES.noneBase - doubleProbBonus) * 1 +
        (ENLIGHTEN_RATES.doubleBase + doubleProbBonus) * (2 * (1 + epiphanyEff)) +
        ENLIGHTEN_RATES.fiveProb * (5 * (1 + epiphanyEff)) +
        ENLIGHTEN_RATES.tenProb * (10 * (1 + epiphanyEff));

    return singleTunaExp * tunaCount * expectedEpiphany * (1 + tunaFinalAmp);
}

export function calculateSubPassives(state, afkDaily, fuzeBase) {
    const subIndDaily =
        afkDaily * (state.artifacts.subIndSpeed || 0) * (1 + (state.artifacts.subIndAmp || 0));

    const fuzeNoCrit =
        (fuzeBase || 0) * (state.artifacts.fuzeExtraBase || 0) * (1 + (state.artifacts.fuzeAmp || 0));
    const fuzeCritProb = state.artifacts.fuzeCritProb || 0;
    const fuzeDaily = fuzeNoCrit * (1 - fuzeCritProb) + fuzeNoCrit * 2 * fuzeCritProb;

    return { subIndDaily, fuzeDaily };
}