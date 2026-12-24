// functions/api/feedback.js

const TYPE_LABELS = {
    bug: 'Bug 回報',
    data: '數值勘誤',
    feature: '功能建議',
    other: '其他'
};

export async function onRequestPost(context) {
    const { request, env } = context;

    let body;
    try {
        body = await request.json();
    } catch {
        return jsonResponse({ ok: false, error: 'invalid_json' }, 400);
    }

    const type = String(body.type || 'other').trim();
    const message = String(body.message || '').trim();
    const tool = String(body.tool || 'hub').trim();
    const lang = String(body.lang || 'zh-TW').trim();
    const version = String(body.version || '').trim();
    const pageUrl = String(body.url || '').trim();

    if (!message || message.length < 3) {
        return jsonResponse({ ok: false, error: 'message_too_short' }, 400);
    }
    if (message.length > 2000) {
        return jsonResponse({ ok: false, error: 'message_too_long' }, 400);
    }

    const typeLabel = TYPE_LABELS[type] || TYPE_LABELS.other;
    const timestamp = new Date().toISOString();

    const tasks = [];

    // 1. 轉發至 Discord Webhook（若 Cloudflare 後台有設定環境變數）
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

        tasks.push(
            fetch(env.DISCORD_WEBHOOK_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(discordPayload)
            }).then((res) => {
                if (!res.ok) throw new Error(`Discord HTTP ${res.status}`);
                return 'discord';
            })
        );
    }

    // 2. 轉發至 Google Apps Script Web App（寫入 Google Sheet）
    if (env.GOOGLE_SHEET_WEBHOOK_URL) {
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
                    url: pageUrl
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
    const anySuccess = results.some((r) => r.status === 'fulfilled');

    if (!anySuccess) {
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