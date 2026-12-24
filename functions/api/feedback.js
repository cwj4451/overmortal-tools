// functions/api/feedback.js

const MAX_FILE_SIZE = 4 * 1024 * 1024; // 4MB
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const TYPE_LABELS = {
    bug: 'Bug 回報',
    data: '數值勘誤',
    feature: '功能建議',
    other: '其他'
};

/** 檢查檔案最前面的 Magic Bytes，確認真的是 JPG / PNG / WebP（防止改副檔名偽裝） */
async function detectImageType(file) {
    const buf = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    if (buf.length < 12) return null;

    // JPG: FF D8 FF
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
        return { mime: 'image/jpeg', ext: 'jpg' };
    }
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
        buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
        buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
    ) {
        return { mime: 'image/png', ext: 'png' };
    }
    // WebP: "RIFF" .... "WEBP"
    if (
        buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 &&
        buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50
    ) {
        return { mime: 'image/webp', ext: 'webp' };
    }
    return null;
}

/** 將 ArrayBuffer 安全轉成 Base64（分塊處理，避免大檔案超過 call stack） */
function bufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
}

export async function onRequestPost(context) {
    const { request, env } = context;

    let formData;
    try {
        formData = await request.formData();
    } catch {
        return jsonResponse({ ok: false, error: 'invalid_form' }, 400);
    }

    const type = String(formData.get('type') || 'other').trim();
    const message = String(formData.get('message') || '').trim();
    const tool = String(formData.get('tool') || 'hub').trim();
    const lang = String(formData.get('lang') || 'zh-TW').trim();
    const version = String(formData.get('version') || '').trim();
    const pageUrl = String(formData.get('url') || '').trim();
    const rawFile = formData.get('image');

    if (!message || message.length < 3) {
        return jsonResponse({ ok: false, error: 'message_too_short' }, 400);
    }
    if (message.length > 2000) {
        return jsonResponse({ ok: false, error: 'message_too_long' }, 400);
    }

    let safeFile = null;
    let fileBuffer = null;

    if (rawFile && typeof rawFile === 'object' && rawFile.size > 0) {
        if (rawFile.size > MAX_FILE_SIZE) {
            return jsonResponse({ ok: false, error: 'file_too_large' }, 400);
        }
        if (!ALLOWED_TYPES.has(rawFile.type)) {
            return jsonResponse({ ok: false, error: 'invalid_file_type' }, 400);
        }
        const detected = await detectImageType(rawFile);
        if (!detected) {
            return jsonResponse({ ok: false, error: 'invalid_image_signature' }, 400);
        }

        fileBuffer = await rawFile.arrayBuffer();
        const safeName = `feedback-${Date.now()}.${detected.ext}`;
        safeFile = new File([fileBuffer], safeName, { type: detected.mime });
    }

    const typeLabel = TYPE_LABELS[type] || TYPE_LABELS.other;
    const timestamp = new Date().toISOString();

    const tasks = [];

    // 1. 轉發至 Discord Webhook（支援附帶圖片）
    if (env.DISCORD_WEBHOOK_URL) {
        const discordPayload = {
            embeds: [
                {
                    title: `[${typeLabel}] ${tool}${version ? ` (${version})` : ''}`,
                    description: message,
                    color: type === 'bug' ? 0xe5484d : type === 'data' ? 0xf5a623 : 0x3b82f6,
                    fields: [
                        { name: '語系', value: lang, inline: true },
                        { name: '時間', value: timestamp, inline: true }
                    ],
                    footer: pageUrl ? { text: pageUrl.slice(0, 200) } : undefined
                }
            ]
        };

        const dForm = new FormData();
        dForm.append('payload_json', JSON.stringify(discordPayload));
        if (safeFile) {
            dForm.append('files[0]', safeFile, safeFile.name);
        }

        tasks.push(
            fetch(env.DISCORD_WEBHOOK_URL, {
                method: 'POST',
                body: dForm
            }).then((res) => {
                if (!res.ok) throw new Error(`Discord HTTP ${res.status}`);
                return 'discord';
            })
        );
    }

    // 2. 轉發至 Google Apps Script Web App（寫入 Google 試算表 + 存圖至雲端資料夾）
    if (env.GOOGLE_SHEET_WEBHOOK_URL) {
        const imageBase64 = safeFile && fileBuffer ? bufferToBase64(fileBuffer) : '';
        const imageMime = safeFile ? safeFile.type : '';
        const imageName = safeFile ? safeFile.name : '';

        tasks.push(
            fetch(env.GOOGLE_SHEET_WEBHOOK_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    timestamp,
                    type,
                    typeLabel,
                    tool,
                    version,
                    lang,
                    message,
                    url: pageUrl,
                    imageBase64,
                    imageMime,
                    imageName
                })
            }).then((res) => {
                if (!res.ok) throw new Error(`Sheet HTTP ${res.status}`);
                return 'sheet';
            })
        );
    }

    if (tasks.length === 0) {
        return jsonResponse({ ok: false, error: 'no_webhook_configured' }, 500);
    }

    const results = await Promise.allSettled(tasks);
    if (!results.some((r) => r.status === 'fulfilled')) {
        return jsonResponse({ ok: false, error: 'forward_failed' }, 502);
    }

    return jsonResponse({ ok: true });
}

function jsonResponse(data, status = 200) {
    return new Response(JSON.stringify(data), {
        status,
        headers: { 'Content-Type': 'application/json; charset=utf-8' }
    });
}