// history-panel.js — 主界面内嵌「历史密码」弹层：渲染与保存
// 由 popup.html 在 popup.js 之前引入，popup.js 通过全局函数调用
const HIST_NUMBERS = '0123456789';
const HIST_SYMBOLS = '!@#$%^&*()_+-=[]{}|;:,.<>?';

function histCharType(ch) {
    if (HIST_NUMBERS.includes(ch)) return 'number';
    if (HIST_SYMBOLS.includes(ch)) return 'symbol';
    return '';
}

function escHtml(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function renderColoredPw(pw) {
    return pw.split('').map(ch => {
        const t = histCharType(ch);
        return t ? `<span class="hist-char ${t}">${escHtml(ch)}</span>`
                 : `<span class="hist-char">${escHtml(ch)}</span>`;
    }).join('');
}

function formatDate(ts) {
    const d = new Date(ts);
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function renderHistory() {
    if (typeof chrome === 'undefined' || !chrome.storage) return;
    chrome.storage.local.get({ pwHistory: [] }, (data) => {
        const all = data.pwHistory || [];
        const list = all.slice().reverse();
        const container = document.getElementById('histList');
        const cnt = document.getElementById('histCount');
        if (cnt) cnt.textContent = '共 ' + all.length + ' 条';
        container.innerHTML = '';

        if (!list.length) {
            container.innerHTML = '<div class="hist-empty">暂无记录，复制或使用密码后自动保存</div>';
            return;
        }

        list.forEach((item, idx) => {
            const div = document.createElement('div');
            div.className = 'hist-item';
            div.innerHTML = `
                <div class="hist-left">
                    <div class="hist-pw">${renderColoredPw(item.password)}</div>
                    <div class="hist-meta">${formatDate(item.ts)}${item.used ? '<span class="hist-tag">已使用</span>' : ''}</div>
                </div>
                <div class="hist-actions">
                    <button class="hist-btn-sm copy-btn" title="复制">⎘</button>
                    <button class="hist-btn-sm del" title="删除">✕</button>
                </div>`;

            div.querySelector('.copy-btn').addEventListener('click', (e) => {
                navigator.clipboard.writeText(item.password).then(() => {
                    const btn = e.currentTarget;
                    btn.textContent = '✓';
                    btn.style.color = '#16a34a';
                    setTimeout(() => {
                        btn.textContent = '⎘';
                        btn.style.color = '';
                    }, 1500);
                });
            });

            div.querySelector('.del').addEventListener('click', () => {
                chrome.storage.local.get({ pwHistory: [] }, (d) => {
                    const arr = d.pwHistory || [];
                    arr.splice(arr.length - 1 - idx, 1);
                    chrome.storage.local.set({ pwHistory: arr }, renderHistory);
                });
            });

            container.appendChild(div);
        });
    });
}

// 保存到历史：同一密码只保留一条，再次复制 / 使用时更新时间；opts.used 为 true 时标记“已使用”
function saveToHistory(pw, opts) {
    if (typeof chrome === 'undefined' || !chrome.storage) return;
    const used = !!(opts && opts.used);
    chrome.storage.local.get({ pwHistory: [] }, (data) => {
        const list = data.pwHistory || [];
        const hit = list.findIndex(it => it.password === pw);
        if (hit >= 0) {
            const it = list.splice(hit, 1)[0];
            it.ts = Date.now();
            if (used) it.used = true;
            list.push(it);
        } else {
            const it = { password: pw, ts: Date.now() };
            if (used) it.used = true;
            list.push(it);
        }
        chrome.storage.local.set({ pwHistory: list }, () => {
            const panel = document.getElementById('histPanel');
            if (panel && panel.style.display !== 'none') renderHistory();
        });
    });
}