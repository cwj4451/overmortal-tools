// shared/js/config.js

/**
 * 全站公開設定與外部網址（統一在此管理，便於日後修改）
 * 注意：切勿在此存放任何機密金鑰或 Webhook 網址
 */
export const SITE_CONFIG = Object.freeze({
    externalLinks: Object.freeze({
        github: 'https://github.com/cwj4451/overmortal-tools'
    }),
    api: Object.freeze({
        feedback: '/api/feedback'
    })
});

/** 全站與各工具版本號（統一在此修改，三語系自動共用） */
export const APP_CONFIG = Object.freeze({
    siteVersion: 'v1.0.1',
    toolVersions: {
        cultivation: 'v1.1.0',
    }
});