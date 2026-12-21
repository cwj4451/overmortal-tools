// tools/cultivation/js/data-loader.js

/**
 * 載入修為計算機所需的 4 份靜態 JSON 資料庫
 */
export async function loadAllData() {
    const [realms, realmStages, treasures, hualingtai] = await Promise.all([
        fetch('./shared/data/realms.json').then((r) => r.json()),
        fetch('./shared/data/realm-stages.json').then((r) => r.json()),
        fetch('./tools/cultivation/data/treasures.json').then((r) => r.json()),
        fetch('./tools/cultivation/data/hualingtai.json').then((r) => r.json())
    ]);

    return { realms, realmStages, treasures, hualingtai };
}

/**
 * 建立線性扁平化的境界階段清單（便於跨境界累加與模擬突破）
 */
export function buildFlatStages(realms) {
    const list = [];
    for (const realm of realms) {
        if (!realm.enabled || !Array.isArray(realm.stages)) continue;
        for (const stage of realm.stages) {
            list.push({
                realmId: realm.id,
                stageId: stage.id,
                exp: stage.exp,
                stageProfile: stage.stageProfile,
                tunaBase: stage.tunaBase,
                absorptionRate: stage.absorptionRate,
                wanYaoBase: realm.wanYaoBase,
                goldenPillBase: realm.goldenPillBase,
                fuzeBase: realm.fuzeBase
            });
        }
    }
    return list;
}

/**
 * 查詢特定境界與階段的資料物件
 */
export function findStage(realms, realmId, stageId) {
    const realm = realms.find((r) => r.id === realmId);
    if (!realm) return null;
    if (!realm.enabled) return { realm, stage: null, disabled: true };
    const stage = realm.stages.find((s) => s.id === stageId) || realm.stages[0];
    return { realm, stage, disabled: false };
}

/**
 * 依總修為百分比反推當前重數（1-based index 或 'full'）
 */
export function getLayerFromPercent(percent, stageProfile, realmStages) {
    if (typeof percent !== 'number' || Number.isNaN(percent) || percent < 0) {
        return { layer: null, error: 'negative_percent' };
    }
    if (percent >= 1) {
        return { layer: 'full', error: null };
    }

    const profile = realmStages[stageProfile];
    if (!Array.isArray(profile) || profile.length === 0) {
        return { layer: 1, error: null };
    }

    let acc = 0;
    for (let i = 0; i < profile.length; i++) {
        acc += profile[i];
        if (percent < acc) {
            return { layer: i + 1, error: null };
        }
    }
    return { layer: 'full', error: null };
}