const NUMBERS = '0123456789';
const SYMBOLS = '!@#$%^&*()_+-=[]{}|;:,.<>?';

function charType(ch) {
    if (NUMBERS.includes(ch)) return 'number';
    if (SYMBOLS.includes(ch)) return 'symbol';
    return 'letter';
}

function renderColored(password) {
    return password.split('').map(ch => {
        const t = charType(ch);
        if (t === 'letter') return `<span class="hist-char">${escHtml(ch)}</span>`;
        return `<span class="hist-char ${t}">${escHtml(ch)}</span>`;
    }).join('');
}

function escHtml(s) {
    return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

function formatDate(ts) {
    const d = new Date(ts);
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function getHistory(cb) {
    if (typeof chrome === 'undefined' || !chrome.storage) { cb([]); return; }
    chrome.storage.local.get({ pwHistory: [] }, (data) => cb(data.pwHistory || []));
}

function saveHistory(list, cb) {
    if (typeof chrome === 'undefined' || !chrome.storage) { if (cb) cb(); return; }
    chrome.storage.local.set({ pwHistory: list }, cb);
}

function copyText(text, btn) {
    navigator.clipboard.writeText(text).then(() => {
        const orig = btn.textContent;
        btn.textContent = '✓';
        btn.style.color = '#16a34a';
        btn.style.borderColor = '#16a34a';
        setTimeout(() => {
            btn.textContent = orig;
            btn.style.color = '';
            btn.style.borderColor = '';
        }, 1500);
    });
}

function render() {
    getHistory((list) => {
        const container = document.getElementById('historyContent');
        const cnt = document.getElementById('histCount');
        if (cnt) cnt.textContent = '共 ' + list.length + ' 条';
        if (!list.length) {
            container.innerHTML = '<div class="history-empty">暂无历史记录<br><small>复制密码后会自动保存</small></div>';
            return;
        }

        container.innerHTML = '';
        const ul = document.createElement('div');
        ul.className = 'history-list';

        [...list].reverse().forEach((item, idx) => {
            const realIdx = list.length - 1 - idx;
            const div = document.createElement('div');
            div.className = 'history-item';
            div.innerHTML = `
                <div class="history-left">
                    <div class="history-pw">${renderColored(item.password)}</div>
                    <div class="history-meta">${formatDate(item.ts)}${item.used ? '<span class="hist-tag">已使用</span>' : ''}</div>
                </div>
                <div class="history-actions">
                    <button class="hist-btn copy-btn" title="复制">⎘</button>
                    <button class="hist-btn del" title="删除">✕</button>
                </div>
            `;

            div.querySelector('.copy-btn').addEventListener('click', (e) => {
                copyText(item.password, e.currentTarget);
            });

            div.querySelector('.del').addEventListener('click', () => {
                getHistory((l) => {
                    l.splice(realIdx, 1);
                    saveHistory(l, render);
                });
            });

            ul.appendChild(div);
        });

        container.appendChild(ul);
    });
}

document.getElementById('clearAllBtn').addEventListener('click', () => {
    if (confirm('确定要清空所有历史记录吗？')) {
        saveHistory([], render);
    }
});

document.addEventListener('DOMContentLoaded', render);
render();
