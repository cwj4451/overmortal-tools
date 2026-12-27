// tools/cultivation/js/sections.js
import {
    createCollapsibleBlock,
    createNumberField,
    createSelectField,
    createCheckbox,
    createText
} from '../../../shared/js/components.js';
import { t } from '../../../shared/js/i18n.js';

/** 輔助函式：建立帶有樣式 class 的 div 容器並塞入子節點 */
function el(tag = 'div', className = '', children = []) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    for (const c of children) {
        if (c instanceof Node) node.appendChild(c);
    }
    return node;
}

/** 輔助函式：建立水平分隔線 */
function divider() {
    const hr = document.createElement('hr');
    hr.className = 'section-divider';
    return hr;
}

/** 輔助函式：產生下拉選單 options（數值範圍，支援多語系格式） */
function rangeOptions(min, max, suffix = '', unitKey = '') {
    const list = [];
    for (let i = min; i <= max; i++) {
        list.push({
            value: String(i),
            label: unitKey ? t(unitKey, { n: i }) : `${i}${suffix}`
        });
    }
    return list;
}

const QUALITY_OPTIONS = [
    { value: 'white', label: '白', labelKey: 'quality.white' },
    { value: 'green', label: '綠', labelKey: 'quality.green' },
    { value: 'blue', label: '藍', labelKey: 'quality.blue' },
    { value: 'purple', label: '紫', labelKey: 'quality.purple' },
    { value: 'gold', label: '金', labelKey: 'quality.gold' },
    { value: 'red', label: '紅', labelKey: 'quality.red' }
];

/** 動態產生星數選項（依當前語系顯示「無 / None」、「X 星 / X★」） */
function getStarOptions(max) {
    return [
        { value: 'none', label: '無', labelKey: 'common.none' },
        ...rangeOptions(0, max, ' 星', 'common.star_fmt')
    ];
}

/**
 * 渲染修為計算機的 8 大折疊區塊至指定容器
 * @param {HTMLElement} mountEl - #cultivation-sections 容器
 * @param {Array} realmOptions - 由 data-loader.js 產生的境界選項陣列
 */
export function renderCultivationSections(mountEl, realmOptions = []) {
    mountEl.textContent = ''; // 清空容器（安全無 XSS）

    const stageOptions = [
        { value: 'early', label: '前期', labelKey: 'stage.early' },
        { value: 'mid', label: '中期', labelKey: 'stage.mid' },
        { value: 'late', label: '後期', labelKey: 'stage.late' }
    ];

    const starOptions8 = getStarOptions(8);
    const starOptions5 = getStarOptions(5);
    const levelOptions30 = rangeOptions(0, 30, ' 級', 'common.level_fmt');

    // 01 目標境界與指定天數（預設展開）
    const block01 = createCollapsibleBlock({
        badge: '01',
        titleKey: 'block.target',
        title: '目標境界與指定天數',
        open: true,
        metaId: 'meta-target',
        children: [
            createSelectField({
                id: 'calc-direction',
                labelKey: 'target.calcDirection',
                label: '主要計算方向',
                bind: 'target.calcDirection',
                options: [
                    { value: 'main', label: '主修', labelKey: 'dir.main' },
                    { value: 'sub', label: '輔修', labelKey: 'dir.sub' },
                    { value: 'third', label: '第三方向', labelKey: 'dir.third' },
                    { value: 'fourth', label: '第四方向', labelKey: 'dir.fourth' }
                ]
            }),
            createSelectField({
                id: 'target-realm',
                labelKey: 'target.realm',
                label: '目標境界',
                bind: 'target.realm',
                options: realmOptions
            }),
            createSelectField({
                id: 'target-stage',
                labelKey: 'target.stage',
                label: '目標階段',
                bind: 'target.stage',
                options: stageOptions
            }),
            createNumberField({
                id: 'target-percent',
                labelKey: 'target.percent',
                label: '目標修為',
                bindPct: 'target.percent',
                suffix: '%',
                min: 0,
                step: 0.1,
                hintKey: 'target.percent_hint',
                hint: '支援輸入超過 100%'
            }),
            createNumberField({
                id: 'calc-days',
                labelKey: 'target.calcDays',
                label: '指定計算天數 (模式 B)',
                bind: 'target.calcDays',
                min: 0,
                step: 1,
                hintKey: 'target.calcDays_hint',
                hint: '填 0 仍會計入背包存貨'
            })
        ]
    });

    // 02 修練進度（固定 4 排，每排最後加上重數預判膠囊）
    const directions = [
        { key: 'main', label: '主修', labelKey: 'dir.main' },
        { key: 'sub', label: '輔修', labelKey: 'dir.sub' },
        { key: 'third', label: '第三方向', labelKey: 'dir.third' },
        { key: 'fourth', label: '第四方向', labelKey: 'dir.fourth' }
    ];

    const dirChildren = [];
    directions.forEach((d, idx) => {
        if (idx > 0) dirChildren.push(divider());

        const layerBadge = createText({ variant: 'badge', text: '--' });
        layerBadge.id = `dir-${d.key}-layer`;

        dirChildren.push(
            createText({ variant: 'row', textKey: d.labelKey, text: d.label }),
            el('div', 'row-fields row-fields--grid', [
                createSelectField({
                    id: `dir-${d.key}-realm`,
                    labelKey: 'common.realm',
                    label: '境界',
                    bind: `directions.${d.key}.realm`,
                    options: realmOptions
                }),
                createSelectField({
                    id: `dir-${d.key}-stage`,
                    labelKey: 'common.stage',
                    label: '階段',
                    bind: `directions.${d.key}.stage`,
                    options: stageOptions
                }),
                createNumberField({
                    id: `dir-${d.key}-pct`,
                    labelKey: 'common.current',
                    label: '當前',
                    bindPct: `directions.${d.key}.percent`,
                    suffix: '%',
                    min: 0,
                    step: 0.01
                }),
                layerBadge
            ])
        );
    });

    const block02 = createCollapsibleBlock({
        badge: '02',
        titleKey: 'block.directions',
        title: '修練進度',
        open: true,
        bodyClass: 'block-body-stack',
        children: [el('div', 'aligned-rows', dirChildren)]
    });

    // 03 洞府
    const block03 = createCollapsibleBlock({
        badge: '03',
        titleKey: 'block.cave',
        title: '洞府',
        open: false,
        metaId: 'meta-cave',
        children: [
            createNumberField({ id: 'cave-aura', labelKey: 'cave.aura', label: '洞府靈氣', bind: 'cave.aura', min: 0 }),
            createNumberField({ id: 'cave-rate', labelKey: 'cave.rate', label: '基礎吸收率 (%)', bindPct: 'cave.rate', min: 0, step: 0.1 }),
            createNumberField({ id: 'cave-extra', labelKey: 'cave.extraRate', label: '額外吸收率 (%)', bindPct: 'cave.extraRate', min: 0, step: 0.1 }),
            createSelectField({
                id: 'stone-quality',
                labelKey: 'cave.stoneQuality',
                label: '納靈石品質',
                bind: 'cave.stoneQuality',
                options: QUALITY_OPTIONS
            })
        ]
    });

    // 04 吐納
    const tunaCountBadge = createText({ variant: 'badge', text: '--' });
    tunaCountBadge.id = 'tuna-total-count';
    const block04 = createCollapsibleBlock({
        badge: '04',
        titleKey: 'block.tuna',
        title: '吐納',
        open: false,
        metaId: 'meta-tuna',
        bodyClass: 'block-body-stack',
        children: [
            createText({ variant: 'sub', textKey: 'tuna.group_artifact', text: '古寶加成' }),
            el('div', 'field-grid', [
                createNumberField({ labelKey: 'tuna.artifactBlue', label: '藍古寶', bindPct: 'tuna.artifactBlue', step: 0.1 }),
                createNumberField({ labelKey: 'tuna.artifactPurple', label: '紫古寶', bindPct: 'tuna.artifactPurple', step: 0.1 }),
                createNumberField({ labelKey: 'tuna.artifactGold', label: '金古寶', bindPct: 'tuna.artifactGold', step: 0.1 }),
                createNumberField({ labelKey: 'tuna.artifactRed', label: '紅古寶', bindPct: 'tuna.artifactRed', step: 0.1 })
            ]),
            divider(),
            createText({ variant: 'sub', textKey: 'tuna.group_other', text: '其他來源加成' }),
            el('div', 'field-grid', [
                createNumberField({ labelKey: 'tuna.technique', label: '功法', bindPct: 'tuna.technique', step: 0.1 }),
                createNumberField({ labelKey: 'tuna.friend', label: '仙友', bindPct: 'tuna.friend', step: 0.1 }),
                createNumberField({ labelKey: 'tuna.starMark', label: '星痕', bindPct: 'tuna.starMark', step: 0.1 }),
                createNumberField({
                    labelKey: 'tuna.rift',
                    label: '仙界裂縫',
                    bindPct: 'tuna.rift',
                    max: 14,
                    step: 0.1,
                    hintKey: 'tuna.rift_hint',
                    hint: '上限 14%'
                }),
                createNumberField({ labelKey: 'tuna.panguTree', label: '盤古神木', bindPct: 'tuna.panguTree', step: 0.1 })
            ]),
            divider(),
            el('div', 'sub-title-row', [
                createText({ variant: 'sub', textKey: 'tuna.group_count', text: '額外吐納次數（基礎 10 次）' }),
                tunaCountBadge
            ]),
            el('div', 'field-grid', [
                createNumberField({ labelKey: 'tuna.countBlue', label: '藍古寶次數', bind: 'tuna.countBlue', min: 0, step: 1 }),
                createNumberField({ labelKey: 'tuna.countPurple', label: '紫古寶次數', bind: 'tuna.countPurple', min: 0, step: 1 }),
                createNumberField({ labelKey: 'tuna.countTechnique', label: '功法次數', bind: 'tuna.countTechnique', min: 0, step: 1 }),
                createNumberField({ labelKey: 'tuna.countFriend', label: '仙友次數', bind: 'tuna.countFriend', min: 0, step: 1 }),
                createNumberField({ labelKey: 'tuna.countPanguTree', label: '盤古神木次數', bind: 'tuna.countPanguTree', min: 0, step: 1 })
            ])
        ]
    });

    // 05 丹藥（加入次數超過 / 缺少警告膠囊）
    const pillBadge = createText({ variant: 'badge', text: '' });
    pillBadge.id = 'pill-count-badge';
    pillBadge.hidden = true;

    const block05 = createCollapsibleBlock({
        badge: '05',
        titleKey: 'block.pills',
        title: '丹藥',
        open: false,
        metaId: 'meta-pills',
        bodyClass: 'block-body-stack',
        children: [
            createText({ variant: 'sub', textKey: 'pills.group_count', text: '每日使用數量（整數）' }),
            el('div', 'field-grid', [
                createNumberField({ labelKey: 'pills.totalLimit', label: '可服藥總次數', bind: 'pills.totalLimit', min: 0, step: 1 }),
                createNumberField({ labelKey: 'pills.countBlue', label: '藍丹數量', bind: 'pills.countBlue', min: 0, step: 1 }),
                createNumberField({ labelKey: 'pills.countPurple', label: '紫丹數量', bind: 'pills.countPurple', min: 0, step: 1 }),
                createNumberField({ labelKey: 'pills.countGold', label: '金丹數量', bind: 'pills.countGold', min: 0, step: 1 })
            ]),
            pillBadge,
            divider(),
            createText({ variant: 'sub', textKey: 'pills.group_exp', text: '各品質單顆修為（整數）' }),
            el('div', 'field-grid', [
                createNumberField({ labelKey: 'pills.expBlue', label: '藍丹修為', bind: 'pills.expBlue', min: 0, step: 1 }),
                createNumberField({ labelKey: 'pills.expPurple', label: '紫丹修為', bind: 'pills.expPurple', min: 0, step: 1 }),
                createNumberField({ labelKey: 'pills.expGold', label: '金丹修為', bind: 'pills.expGold', min: 0, step: 1 }),
                createNumberField({ labelKey: 'pills.expRed', label: '紅丹修為', bind: 'pills.expRed', min: 0, step: 1 })
            ])
        ]
    });

    // 06 至寶（一列一種共 3 列）
    const block06 = createCollapsibleBlock({
        badge: '06',
        titleKey: 'block.treasures',
        title: '至寶',
        open: false,
        metaId: 'meta-treasures',
        bodyClass: 'block-body-stack',
        children: [
            el('div', 'aligned-rows', [
                createText({ variant: 'row', textKey: 'treasure.bottle', text: '星海瓶' }),
                el('div', 'row-fields', [
                    createSelectField({ labelKey: 'treasure.star', label: '星數', bind: 'treasures.bottle.star', options: starOptions8 }),
                    createCheckbox({ labelKey: 'treasure.transmute', label: '幻化', bindBool: 'treasures.bottle.transmute' }),
                    createCheckbox({ labelKey: 'treasure.chanceBonus', label: '機緣 +100', bindBool: 'treasures.bottle.chanceBonus' }),
                    createSelectField({
                        labelKey: 'treasure.convertQuality',
                        label: '轉化丹藥品質',
                        bind: 'treasures.bottle.convertQuality',
                        options: [
                            { value: 'wgb', label: '白 / 綠 / 藍丹', labelKey: 'treasure.quality_wgb' },
                            { value: 'purple', label: '紫丹', labelKey: 'treasure.quality_purple' },
                            { value: 'gold', label: '金丹', labelKey: 'treasure.quality_gold' }
                        ]
                    })
                ]),

                divider(),

                createText({ variant: 'row', textKey: 'treasure.mirror', text: '雙星鏡' }),
                el('div', 'row-fields', [
                    createSelectField({ labelKey: 'treasure.star', label: '星數', bind: 'treasures.mirror.star', options: starOptions8 }),
                    createCheckbox({ labelKey: 'treasure.transmute', label: '幻化', bindBool: 'treasures.mirror.transmute' }),
                    createCheckbox({ labelKey: 'treasure.chanceBonus', label: '機緣 +100', bindBool: 'treasures.mirror.chanceBonus' })
                ]),

                divider(),

                createText({ variant: 'row', textKey: 'treasure.chenZhu', text: '逆塵珠' }),
                el('div', 'row-fields', [
                    createSelectField({ labelKey: 'treasure.star', label: '星數', bind: 'treasures.chenZhu.star', options: starOptions5 }),
                    createCheckbox({ labelKey: 'treasure.transmute', label: '幻化', bindBool: 'treasures.chenZhu.transmute' }),
                    createCheckbox({ labelKey: 'treasure.chanceBonus', label: '機緣 +100', bindBool: 'treasures.chenZhu.chanceBonus' }),
                    createText({ variant: 'badge', textKey: 'treasure.subOnlyBadge', text: '僅作用於輔修' })
                ])
            ])
        ]
    });

    // 07 化靈台
    const block07 = createCollapsibleBlock({
        badge: '07',
        titleKey: 'block.hualingtai',
        title: '化靈台',
        open: false,
        metaId: 'meta-hualingtai',
        bodyClass: 'block-body-stack',
        children: [
            el('div', 'field-grid', [
                createSelectField({ labelKey: 'hualingtai.quality', label: '化靈台品質', bind: 'hualingtai.quality', options: QUALITY_OPTIONS }),
                createSelectField({ labelKey: 'hualingtai.expLevel', label: '修為等級', bind: 'hualingtai.expLevel', options: levelOptions30 }),
                createSelectField({ labelKey: 'hualingtai.qualityLevel', label: '品質等級', bind: 'hualingtai.qualityLevel', options: levelOptions30 }),
                createSelectField({ labelKey: 'hualingtai.surgeLevel', label: '靈湧等級', bind: 'hualingtai.surgeLevel', options: levelOptions30 }),
                createNumberField({
                    id: 'wanyao-weekly',
                    labelKey: 'wanyao.weeklyCount',
                    label: '每週取得數量',
                    bind: 'wanYao.weeklyCount',
                    min: 0,
                    step: 1
                }),
                createSelectField({
                    id: 'wanyao-mode',
                    labelKey: 'wanyao.mode',
                    label: '萬妖果使用方式',
                    bind: 'wanYao.mode',
                    options: [
                        { value: 'eat', label: '有就吃', labelKey: 'wanyao.mode_eat' },
                        { value: 'save', label: '存著', labelKey: 'wanyao.mode_save' }
                    ]
                })
            ]),
            el('div', 'check-row', [
                createCheckbox({ labelKey: 'hualingtai.expPerLevel4Pct', label: '修為每次升級 4%', bindBool: 'hualingtai.expPerLevel4Pct' }),
                createCheckbox({ labelKey: 'hualingtai.isMaxRealm', label: '當前最高境界 (+50%)', bindBool: 'hualingtai.isMaxRealm' })
            ])
        ]
    });

    // 08 崑崙古寶（分 4 排）
    const block08 = createCollapsibleBlock({
        badge: '08',
        titleKey: 'block.artifacts',
        title: '崑崙古寶',
        open: false,
        metaId: 'meta-artifacts',
        bodyClass: 'block-body-stack',
        children: [
            el('div', 'aligned-rows', [
                createText({ variant: 'row', textKey: 'artifacts.row_tuna', text: '吐納' }),
                el('div', 'row-fields', [
                    createNumberField({ labelKey: 'artifacts.tunaEpiphanyEffect', label: '頓悟效果 (%)', bindPct: 'artifacts.tunaEpiphanyEffect', step: 0.1 }),
                    createNumberField({ labelKey: 'artifacts.tunaDoubleProb', label: '雙倍機率 (%)', bindPct: 'artifacts.tunaDoubleProb', step: 0.1 }),
                    createNumberField({ labelKey: 'artifacts.tunaBonus', label: '額外加成 (%)', bindPct: 'artifacts.tunaBonus', step: 0.1 })
                ]),

                divider(),

                createText({ variant: 'row', textKey: 'artifacts.row_stone', text: '納靈石' }),
                el('div', 'row-fields', [
                    createNumberField({ labelKey: 'artifacts.stoneAuraEffect', label: '吸收靈氣效果 (%)', bindPct: 'artifacts.stoneAuraEffect', step: 0.1 }),
                    createNumberField({ labelKey: 'artifacts.stoneExtraYield', label: '額外收益 (%)', bindPct: 'artifacts.stoneExtraYield', step: 0.1 }),
                    createNumberField({ labelKey: 'artifacts.stoneExtraSpeed', label: '額外修練速度 (%)', bindPct: 'artifacts.stoneExtraSpeed', step: 0.1 })
                ]),

                divider(),

                createText({ variant: 'row', textKey: 'artifacts.row_subInd', text: '輔修獨立修練' }),
                el('div', 'row-fields', [
                    createNumberField({ labelKey: 'artifacts.subIndSpeed', label: '修練速度 (%)', bindPct: 'artifacts.subIndSpeed', step: 0.1 }),
                    createNumberField({ labelKey: 'artifacts.subIndAmp', label: '效果放大 (%)', bindPct: 'artifacts.subIndAmp', step: 0.1 })
                ]),

                divider(),

                createText({ variant: 'row', textKey: 'artifacts.row_fuze', text: '福澤葫蘆' }),
                el('div', 'row-fields', [
                    createNumberField({ labelKey: 'artifacts.fuzeExtraBase', label: '額外基礎修為 (%)', bindPct: 'artifacts.fuzeExtraBase', step: 0.1 }),
                    createNumberField({ labelKey: 'artifacts.fuzeAmp', label: '效果放大 (%)', bindPct: 'artifacts.fuzeAmp', step: 0.1 }),
                    createNumberField({ labelKey: 'artifacts.fuzeCritProb', label: '爆擊機率 (%)', bindPct: 'artifacts.fuzeCritProb', step: 0.1 })
                ])
            ])
        ]
    });

    // 一次掛載所有區塊
    mountEl.append(block01, block02, block03, block04, block05, block06, block07, block08);
}