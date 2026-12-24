// shared/js/feedback.js
import { getCurrentLang, t } from './i18n.js';

/**
 * 初始化全站意見回饋彈窗（綁定 <dialog id="feedback-dialog"> 內的表單）
 * @param {object} options
 * @param {() => string} options.getActiveTool - 取得當前啟用中的工具 ID
 */
export function initFeedback({ getActiveTool }) {
    const dialog = document.getElementById('feedback-dialog');
    if (!dialog) return;

    const form = dialog.querySelector('form');
    if (!form) return;

    const typeSelect = form.querySelector('select[name="type"], #feedback-type');
    const messageInput = form.querySelector('textarea[name="message"], #feedback-message');
    const submitBtn = form.querySelector('button[type="submit"]');

    // 建立或取得狀態訊息顯示區
    let statusEl = form.querySelector('#feedback-status');
    if (!statusEl) {
        statusEl = document.createElement('p');
        statusEl.id = 'feedback-status';
        statusEl.className = 'feedback-status';
        statusEl.hidden = true;
        form.appendChild(statusEl);
    }

    const setStatus = (text, kind = '') => {
        statusEl.hidden = !text;
        statusEl.textContent = text;
        statusEl.className = kind ? `feedback-status is-${kind}` : 'feedback-status';
    };

    const tr = (key, fallback) => {
        const val = t(key);
        return val !== key ? val : fallback;
    };

    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        const message = (messageInput?.value || '').trim();
        if (message.length < 3) {
            setStatus(tr('feedback.err_short', '請至少輸入 3 個字以上的內容。'), 'error');
            return;
        }

        const versionEl = document.getElementById('tool-version');
        const payload = {
            type: typeSelect?.value || 'other',
            message,
            tool: typeof getActiveTool === 'function' ? getActiveTool() : 'cultivation',
            lang: getCurrentLang(),
            version: versionEl?.textContent?.trim() || '',
            url: window.location.href
        };

        if (submitBtn) submitBtn.disabled = true;
        setStatus(tr('feedback.sending', '傳送中...'), 'loading');

        try {
            const res = await fetch('/api/feedback', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.ok) {
                throw new Error(data.error || `HTTP ${res.status}`);
            }

            setStatus(tr('feedback.success', '感謝您的回饋，我們已收到！'), 'success');
            form.reset();

            setTimeout(() => {
                dialog.close();
                setStatus('');
            }, 1200);
        } catch {
            setStatus(tr('feedback.error', '傳送失敗，請稍後再試。'), 'error');
        } finally {
            if (submitBtn) submitBtn.disabled = false;
        }
    });

    // 關閉彈窗時順便清空提示文字
    dialog.addEventListener('close', () => {
        setStatus('');
    });
}