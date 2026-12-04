// background.js — 记录活跃元素并填充密码
// popup 打开时 activeElement 会切换到 popup，所以由 content.js 记录最后聚焦的输入框。
// 关键：登录/注册弹窗常以 iframe 形式嵌入（如 eqxiu.com/auth/reg/phone），
// 因此注入覆盖所有 frame，每个 frame 各自读取它记录的聚焦框。
// 注册页常见「密码 + 确认密码」两个框：光标在其中任一个时，两个框同一时刻一起填入。
//
// 两段式：先只认「聚焦框」（mode=tracked），只有所有 frame 都没命中时，
// 才在 mode=scan 下按特征扫描空密码框。这样既支持 iframe 弹窗，
// 也不会在页面有多个无关密码框时乱填。

// 在页面内执行的填充逻辑（会被序列化注入，不能引用外部变量）
function fillInPage(password, mode) {
    function usable(el) {
        if (!el || !el.isConnected || el.disabled || el.readOnly) return false;
        if (el.getClientRects().length === 0) return false;
        return getComputedStyle(el).visibility !== 'hidden';
    }

    // 站点常用 type="text" + onfocus 转 password（如易企秀），需要靠特征识别
    function looksLikePassword(el) {
        if (!el || el.tagName !== 'INPUT') return false;
        const type = (el.type || '').toLowerCase();
        if (type === 'password') return true;
        if (type !== 'text' && type !== '') return false;
        const hint = [
            el.placeholder, el.name, el.id,
            el.getAttribute('ng-model'), el.getAttribute('autocomplete')
        ].filter(Boolean).join(' ');
        return /password|passwd|pwd|密码/i.test(hint);
    }

    function setValue(el) {
        // 先聚焦：部分站点在 focus 时才把 type 切成 password
        el.focus();
        const proto = el.tagName === 'TEXTAREA'
            ? window.HTMLTextAreaElement.prototype
            : window.HTMLInputElement.prototype;
        const desc = Object.getOwnPropertyDescriptor(proto, 'value');
        if (desc && desc.set) desc.set.call(el, password);
        else el.value = password;
        el.dispatchEvent(new Event('input',  { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
    }

    // 主框 + 一个空的配对框（确认密码），不覆盖用户已输入的内容
    function fillGroup(primary, mates) {
        const targets = [primary];
        const mate = (mates || []).find(el => el !== primary && el.value === '');
        if (mate) targets.push(mate);
        let n = 0;
        for (const el of targets) {
            try { setValue(el); n++; } catch (e) { /* 单个框失败不影响其他 */ }
        }
        return n;
    }

    if (mode === 'tracked') {
        const tracked = window.__lastFocusedInput;
        if (!tracked || !usable(tracked) || !looksLikePassword(tracked)) return { filled: 0, via: 'none' };
        const scope = tracked.form || tracked.closest('form') || document;
        const mates = Array.from(scope.querySelectorAll('input'))
            .filter(el => el !== tracked && usable(el) && looksLikePassword(el));
        return { filled: fillGroup(tracked, mates), via: 'tracked' };
    }

    // 兜底：本 frame 内扫描密码框（页面重渲染导致聚焦记录失效、或内容脚本晚注入时）
    // 优先填空框；若都已填过内容，则认这个框存在但不再覆盖
    const all = Array.from(document.querySelectorAll('input'))
        .filter(el => usable(el) && looksLikePassword(el));
    if (!all.length) return { filled: 0, via: 'none' };
    const empty = all.filter(el => el.value === '');
    if (!empty.length) return { filled: 0, via: 'found-filled' };
    return { filled: fillGroup(empty[0], empty.slice(1)), via: 'scan' };
}

function runInPage(tabId, password, mode, done) {
    chrome.scripting.executeScript({
        target: { tabId, allFrames: true },
        func: fillInPage,
        args: [password, mode]
    }, (results) => {
        if (chrome.runtime.lastError || !Array.isArray(results)) { done(0); return; }
        let filled = 0;
        for (const r of results) {
            if (r && r.result && typeof r.result.filled === 'number') filled += r.result.filled;
        }
        done(filled);
    });
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    // 任一 frame 发现密码管理器浮层 → 广播给同一标签页的**所有** frame。
    // 1Password 的按钮常渲染在顶层文档、悬浮在跨域 iframe 之上，
    // iframe 内部读不到父文档，只能靠这条广播让它知道「右边被占了」。
    if (message.type === 'PM_HOST_PRESENT') {
        const tabId = sender && sender.tab && sender.tab.id;
        if (tabId != null) {
            chrome.tabs.sendMessage(tabId, { type: 'PM_HOST_PRESENT' }, () => {
                void chrome.runtime.lastError;   // 部分 frame 没有监听者，忽略
            });
        }
        sendResponse({ ok: true });
        return;
    }

    if (message.type !== 'FILL_PASSWORD') return;

    // 页内浮层（inline）发来的请求：明确知道是哪个 frame、哪个输入框，
    // 直接在该 frame 内填充，不再全窗口扫描，避免同页多个密码框时填错位置。
    if (message.frameScoped && sender && sender.tab && sender.tab.id != null && sender.frameId != null) {
        chrome.scripting.executeScript({
            target: { tabId: sender.tab.id, frameIds: [sender.frameId] },
            func: fillInPage,
            args: [message.password, 'tracked']
        }, (results) => {
            if (chrome.runtime.lastError || !Array.isArray(results)) {
                sendResponse({ success: false, filled: 0 });
                return;
            }
            let filled = 0;
            for (const r of results) {
                if (r && r.result && typeof r.result.filled === 'number') filled += r.result.filled;
            }
            // tracked 未命中时，退回到同 frame 内的特征扫描
            if (filled > 0) { sendResponse({ success: true, filled }); return; }
            chrome.scripting.executeScript({
                target: { tabId: sender.tab.id, frameIds: [sender.frameId] },
                func: fillInPage,
                args: [message.password, 'scan']
            }, (res2) => {
                if (chrome.runtime.lastError || !Array.isArray(res2)) {
                    sendResponse({ success: false, filled: 0 });
                    return;
                }
                let n = 0;
                for (const r of res2) {
                    if (r && r.result && typeof r.result.filled === 'number') n += r.result.filled;
                }
                sendResponse({ success: n > 0, filled: n });
            });
        });
        return true;
    }

    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const tab = tabs && tabs[0];
        if (!tab || tab.id == null) { sendResponse({ success: false, filled: 0 }); return; }

        runInPage(tab.id, message.password, 'tracked', (filled) => {
            if (filled > 0) { sendResponse({ success: true, filled }); return; }
            runInPage(tab.id, message.password, 'scan', (scanned) => {
                sendResponse({ success: scanned > 0, filled: scanned });
            });
        });
    });
    return true; // 保持异步通道
});
