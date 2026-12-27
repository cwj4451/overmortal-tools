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

    const typeSelect = form.querySelector('select[name="type"], #fb-type, #feedback-type');
    const messageInput = form.querySelector('textarea[name="message"], #fb-message, #feedback-message');
    const submitBtn = form.querySelector('button[type="submit"]');

    // 對齊 index.html 內的 #fb-status
    let statusEl = form.querySelector('#fb-status, #feedback-status');
    if (!statusEl) {
        statusEl = document.createElement('p');
        statusEl.id = 'fb-status';
        statusEl.className = 'dialog-status';
        statusEl.setAttribute('role', 'status');
        statusEl.setAttribute('aria-live', 'polite');
        statusEl.hidden = true;
        form.appendChild(statusEl);
    }

    let closeTimer = null;
    let submitSeq = 0; // 用來標記目前這一次送出，關窗後舊回應就不再關窗

    const cancelPendingClose = () => {
        clearTimeout(closeTimer);
        closeTimer = null;
    };

    const setStatus = (text, kind = '') => {
        statusEl.hidden = !text;
        statusEl.textContent = text;
        statusEl.className = kind ? `dialog-status is-${kind}` : 'dialog-status';
    };

    const tr = (key, fallback) => {
        const val = t(key);
        return val !== key ? val : fallback;
    };

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        cancelPendingClose();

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

        const mySeq = ++submitSeq;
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

            // 等待回應期間若使用者已關閉或重開彈窗，就不動畫面也不倒數關窗
            if (mySeq !== submitSeq) return;

            setStatus(tr('feedback.success', '感謝您的回饋，我們已收到！'), 'success');
            form.reset();

            cancelPendingClose();
            closeTimer = setTimeout(() => {
                if (mySeq === submitSeq && dialog.open) {
                    dialog.close();
                    setStatus('');
                }
            }, 1200);
        } catch {
            if (mySeq !== submitSeq) return;
            setStatus(tr('feedback.error', '傳送失敗，請稍後再試。'), 'error');
        } finally {
            if (mySeq === submitSeq && submitBtn) {
                submitBtn.disabled = false;
            }
        }
    });

    // 關閉彈窗時：讓所有飛行中的舊請求失效、清除計時器並復原按鈕
    dialog.addEventListener('close', () => {
        submitSeq++;
        cancelPendingClose();
        setStatus('');
        if (submitBtn) submitBtn.disabled = false;
    });
}