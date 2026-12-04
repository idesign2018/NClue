// content.js — 追踪用户最后聚焦的输入框 + 上报密码管理器浮层
// popup 打开后 activeElement 会切换到 popup frame，
// 所以提前记录，供 background.js 填充时使用。
//
// 另一职责：检测本 frame 内是否出现其它密码管理器（1Password 等）的浮层，
// 并上报给 background 广播到同一标签页的所有 frame。
// 原因：1Password 的按钮常常渲染在「顶层文档」并悬浮在跨域 iframe 之上，
// 而密码输入框在 iframe 里 —— iframe 内的脚本读不到父文档，
// 必须靠这条消息通道把「有密码管理器」这个事实传进去。

(function () {
    function track(e) {
        const el = e.target;
        if (
            el &&
            (el.tagName === 'INPUT' ||
             el.tagName === 'TEXTAREA' ||
             el.isContentEditable)
        ) {
            window.__lastFocusedInput = el;
        }
    }

    document.addEventListener('focusin', track, true);
    document.addEventListener('mousedown', (e) => {
        const el = e.target;
        if (
            el &&
            (el.tagName === 'INPUT' ||
             el.tagName === 'TEXTAREA' ||
             el.isContentEditable)
        ) {
            window.__lastFocusedInput = el;
        }
    }, true);

    // ── 密码管理器浮层检测 ──────────────────────────────────
    // 只认确定的特征，避免把 Element UI 的 el-icon 之类误判。
    // 逐个查询而不是拼成一个大选择器：单个选择器异常时不会让整段逻辑中断。
    const PM_SELECTORS = [
        'com-1password-button',
        'com-1password-menu',
        '#1p-menu-live-region',
        '[data-1p-ignore]',
        '[data-bitwarden-watching]',
        '[data-lastpass-icon-root]'
    ];

    let reported = false;

    function findPmHost() {
        for (const sel of PM_SELECTORS) {
            try {
                const hit = document.querySelector(sel);
                if (hit) return hit;
            } catch (e) { /* 该选择器不可用时跳过 */ }
        }
        return null;
    }

    function reportPm() {
        if (reported) return;
        if (!findPmHost()) return;
        reported = true;
        try {
            chrome.runtime.sendMessage({ type: 'PM_HOST_PRESENT' }, () => {
                void chrome.runtime.lastError;   // 没有监听者时忽略
            });
        } catch (e) { /* 扩展上下文失效时忽略 */ }
    }

    // 初次检查 + 观察后续插入（1Password 通常在聚焦后才注入）
    reportPm();
    if (typeof MutationObserver !== 'undefined') {
        const mo = new MutationObserver(() => {
            reportPm();
            if (reported) mo.disconnect();
        });
        mo.observe(document.documentElement, { childList: true, subtree: true });
        // 兜底：某些情况下注入发生在观察之前
        setTimeout(() => { reportPm(); if (reported) mo.disconnect(); }, 2500);
    }
})();
