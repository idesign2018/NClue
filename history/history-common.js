// history-common.js — 历史密码公共部分：图标、状态标签、状态切换
// 主界面弹层（history-panel.js）与独立历史页（history.js）共用，保证视觉与逻辑一致
const HistUI = (() => {
    const svg = (size, sw, body) =>
        `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

    // 与主界面复制按钮 / 清空按钮同一套线性图标
    const COPY  = '<rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>';
    const CHECK = '<polyline points="20 6 9 17 4 12"/>';
    const TRASH = '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>';

    const icons = {
        copy:  (s) => svg(s, 2, COPY),
        check: (s) => svg(s, 2.5, CHECK),
        trash: (s) => svg(s, 2, TRASH)
    };

    // 状态：used=已使用（填入成功）；pending=待使用（未找到输入框，已复制）
    function status(item) {
        if (item.used) return 'used';
        if (item.pending) return 'pending';
        return '';
    }

    function tagHtml(item) {
        const st = status(item);
        if (st === 'used') {
            return '<button type="button" class="hist-tag" title="点击切换为「待使用」">已使用</button>';
        }
        if (st === 'pending') {
            return '<button type="button" class="hist-tag pending" title="点击切换为「已使用」">待使用</button>';
        }
        return '';
    }

    // 已使用 ⇄ 待使用 互相切换（按密码定位，同一密码在历史中只有一条）
    function toggleStatus(pw, cb) {
        if (typeof chrome === 'undefined' || !chrome.storage) return;
        chrome.storage.local.get({ pwHistory: [] }, (data) => {
            const list = data.pwHistory || [];
            const it = list.find(x => x.password === pw);
            if (!it) { if (cb) cb(); return; }
            if (it.used) { delete it.used; it.pending = true; }
            else { delete it.pending; it.used = true; }
            chrome.storage.local.set({ pwHistory: list }, cb);
        });
    }

    // 复制成功反馈：图标切换为对勾并变绿，稍后还原
    function copyFeedback(btn, size) {
        btn.innerHTML = icons.check(size);
        btn.classList.add('ok');
        clearTimeout(btn._t);
        btn._t = setTimeout(() => {
            btn.innerHTML = icons.copy(size);
            btn.classList.remove('ok');
        }, 1500);
    }

    // 绑定条目内的 复制 / 状态标签 事件（删除由各页面自行处理）
    function bindItem(div, item, size, rerender) {
        const copyBtn = div.querySelector('.copy-btn');
        copyBtn.addEventListener('click', () => {
            navigator.clipboard.writeText(item.password).then(() => copyFeedback(copyBtn, size));
        });
        const tag = div.querySelector('.hist-tag');
        if (tag) tag.addEventListener('click', () => toggleStatus(item.password, rerender));
    }

    return { icons, status, tagHtml, toggleStatus, bindItem };
})();
