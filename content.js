// content.js — 追踪用户最后聚焦的输入框
// popup 打开后 activeElement 会切换到 popup frame，
// 所以提前记录，供 background.js 填充时使用。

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
})();
