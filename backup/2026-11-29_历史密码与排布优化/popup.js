const CHARSETS = {
    lowercase: 'abcdefghijklmnopqrstuvwxyz',
    uppercase: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    numbers: '0123456789',
    symbols: '!@#$%^&*()_+-=[]{}|;:,.<>?'
};
const SIMILAR = 'il1Lo0O';
const CONFUSING = 'il1Lo0O{}[]()|/\\';

let config = {
    type: 'random',
    length: 16,
    numbers: 5,
    symbols: 6,
    custom: '',
    connect: false,
    randomCase: false,
    excludeSimilar: true,
    excludeConfusing: false,
    excludeRepeat: true,
    excludeCustom: '',
    wordCount: 4,
    separator: '-',
    capitalize: false,
    addNumber: false
};

let currentPassword = '';

// ── Helpers ──────────────────────────────────────────────
function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

function filterCharset(cs) {
    let s = cs;
    if (config.excludeSimilar)   s = s.split('').filter(c => !SIMILAR.includes(c)).join('');
    if (config.excludeConfusing) s = s.split('').filter(c => !CONFUSING.includes(c)).join('');
    if (config.excludeCustom)    s = s.split('').filter(c => !config.excludeCustom.includes(c)).join('');
    return s;
}

function pickRand(cs, n) {
    if (!cs || n <= 0) return [];
    const result = [];
    if (config.excludeRepeat) {
        const pool = shuffle(cs.split(''));
        for (let i = 0; i < Math.min(n, pool.length); i++) result.push(pool[i]);
    } else {
        for (let i = 0; i < n; i++) result.push(cs[Math.floor(Math.random() * cs.length)]);
    }
    return result;
}

function randomizeCaseChar(ch) {
    if (!config.randomCase) return ch;
    if (!/[a-z]/i.test(ch)) return ch;
    return Math.random() < 0.5 ? ch.toUpperCase() : ch.toLowerCase();
}

// ── Password generators ───────────────────────────────────
function genRandom() {
    const { length, numbers: numCt, symbols: symCt, custom, connect, randomCase } = config;
    
    if (custom && connect) {
        // 连一起：自定义内容放在前面，然后剩余字符
        const nCount = clamp(numCt, 0, length - custom.length);
        const sCount = clamp(symCt, 0, length - custom.length - nCount);
        const lCount = Math.max(0, length - custom.length - nCount - sCount);

        const letters = filterCharset(CHARSETS.lowercase + CHARSETS.uppercase);
        const nums    = filterCharset(CHARSETS.numbers);
        const syms    = filterCharset(CHARSETS.symbols);

        const others = shuffle([
            ...pickRand(letters, lCount),
            ...pickRand(nums, nCount),
            ...pickRand(syms, sCount)
        ]);
        return (custom + others.join('')).slice(0, length).map(randomizeCaseChar).join('');
    }
    
    // 随机分布
    const nCount = clamp(numCt, 0, length);
    const sCount = clamp(symCt, 0, length - nCount);
    const lCount = Math.max(0, length - nCount - sCount);

    const letters = filterCharset(CHARSETS.lowercase + CHARSETS.uppercase);
    const nums    = filterCharset(CHARSETS.numbers);
    const syms    = filterCharset(CHARSETS.symbols);

    const parts = shuffle([
        ...pickRand(letters, lCount),
        ...pickRand(nums, nCount),
        ...pickRand(syms, sCount)
    ]);

    if (custom) {
        const others = parts.filter(c => !custom.includes(c)).slice(0, Math.max(0, length - custom.length));
        const combined = [...others];
        for (const ch of custom) {
            const pos = Math.floor(Math.random() * (combined.length + 1));
            combined.splice(pos, 0, ch);
        }
        return combined.slice(0, length).map(randomizeCaseChar).join('');
    }

    return parts.slice(0, length).map(randomizeCaseChar).join('');
}

function genAlphanumeric() {
    const { length, numbers: numCt, custom, connect, randomCase } = config;
    
    if (custom && connect) {
        const nCount = clamp(numCt, 0, length - custom.length);
        const lCount = Math.max(0, length - custom.length - nCount);
        const letters = filterCharset(CHARSETS.lowercase + CHARSETS.uppercase);
        const nums    = filterCharset(CHARSETS.numbers);
        const others = shuffle([...pickRand(letters, lCount), ...pickRand(nums, nCount)]);
        return (custom + others.join('')).slice(0, length).map(randomizeCaseChar).join('');
    }
    
    const nCount = clamp(numCt, 0, length);
    const lCount = Math.max(0, length - nCount);
    const letters = filterCharset(CHARSETS.lowercase + CHARSETS.uppercase);
    const nums    = filterCharset(CHARSETS.numbers);
    const parts   = shuffle([...pickRand(letters, lCount), ...pickRand(nums, nCount)]);

    if (custom) {
        const others = parts.filter(c => !custom.includes(c)).slice(0, Math.max(0, length - custom.length));
        const combined = [...others];
        for (const ch of custom) {
            const pos = Math.floor(Math.random() * (combined.length + 1));
            combined.splice(pos, 0, ch);
        }
        return combined.slice(0, length).map(randomizeCaseChar).join('');
    }
    return parts.slice(0, length).map(randomizeCaseChar).join('');
}

function genPIN() {
    return pickRand(filterCharset(CHARSETS.numbers), config.length).join('');
}

function genPassphrase() {
    const { wordCount, separator, capitalize, addNumber, custom, randomCase } = config;
    const words = [];
    for (let i = 0; i < wordCount; i++) {
        let w = WORDLIST[Math.floor(Math.random() * WORDLIST.length)];
        if (capitalize) w = w.charAt(0).toUpperCase() + w.slice(1);
        if (randomCase) w = w.split('').map(ch => Math.random() < 0.5 ? ch.toUpperCase() : ch).join('');
        words.push(w);
    }

    // 分隔符可以是自定义字符
    const sep = custom || separator;
    let phrase = words.join(sep);
    if (addNumber) phrase += Math.floor(Math.random() * 900 + 100);
    return phrase;
}

function generatePassword() {
    switch (config.type) {
        case 'random':       return genRandom();
        case 'alphanumeric': return genAlphanumeric();
        case 'PIN':          return genPIN();
        case 'passphrase':   return genPassphrase();
        default:             return genRandom();
    }
}

// ── Render ────────────────────────────────────────────────
function charType(ch) {
    if (config.custom && config.custom.includes(ch)) return 'custom';
    if (CHARSETS.numbers.includes(ch)) return 'number';
    if (CHARSETS.symbols.includes(ch)) return 'symbol';
    return 'letter';
}

// 密码过长时切到紧凑字号，避免弹窗出现滚动条
const DENSE_THRESHOLD = 34;
function applyDensity(pw) {
    const box = document.getElementById('passwordInput');
    if (!box) return;
    box.classList.toggle('dense', (pw || '').length > DENSE_THRESHOLD);
}

function renderPassword(pw) {
    const box = document.getElementById('passwordInput');
    box.innerHTML = '';
    if (!pw) {
        const ph = document.createElement('span');
        ph.style.cssText = 'opacity:.35;font-size:13px;';
        ph.textContent = '点击刷新生成密码';
        box.appendChild(ph);
        applyDensity('');
        return;
    }
    for (const ch of pw) {
        const sp = document.createElement('span');
        sp.className = 'password-char ' + charType(ch);
        sp.textContent = ch;
        box.appendChild(sp);
    }
    applyDensity(pw);
}

// 全新随机生成（仅刷新按钮调用）
function generate() {
    currentPassword = generatePassword();
    renderPassword(currentPassword);
}

// 仅重新排布/格式化当前密码（所有选项调整调用）
// 重排：把 custom 前置/随机插入，大小写转换，不换字符
function reformat() {
    if (!currentPassword) { generate(); return; }

    const { custom, connect, randomCase, capitalize } = config;
    let chars = currentPassword.split('');

    // 大小写处理
    chars = chars.map(ch => {
        if (randomCase && /[a-z]/i.test(ch)) {
            return Math.random() < 0.5 ? ch.toUpperCase() : ch.toLowerCase();
        }
        return ch;
    });

    // 若有自定义内容，检查是否已在密码中，不在则替换等量字符插入
    if (custom) {
        // 移除已有的自定义字符位置
        const withoutCustom = chars.filter(c => !custom.includes(c));
        const customChars = custom.split('');

        if (connect) {
            // 连一起：自定义在前
            const others = withoutCustom.slice(0, Math.max(0, config.length - customChars.length));
            chars = [...customChars, ...others].slice(0, config.length);
        } else {
            // 随机散落
            const others = withoutCustom.slice(0, Math.max(0, config.length - customChars.length));
            const combined = [...others];
            for (const ch of customChars) {
                const pos = Math.floor(Math.random() * (combined.length + 1));
                combined.splice(pos, 0, ch);
            }
            chars = combined.slice(0, config.length);
        }
    }

    currentPassword = chars.join('');
    renderPassword(currentPassword);
}

// ── Sync UI → config ──────────────────────────────────────
function syncConfig() {
    config.length  = clamp(parseInt(document.getElementById('lengthInput').value,  10) || 16, 4,  200);
    config.numbers = clamp(parseInt(document.getElementById('numbersInput').value, 10) || 5,  0,  32);
    config.symbols = clamp(parseInt(document.getElementById('symbolsInput').value, 10) || 6,  0,  32);
    config.custom  = document.getElementById('customInput').value;
    config.connect = document.getElementById('connectToggle').checked;
    config.randomCase = document.getElementById('randomCaseToggle').checked;
    config.excludeSimilar   = document.getElementById('excludeSimilar').checked;
    config.excludeConfusing = document.getElementById('excludeConfusing').checked;
    config.excludeRepeat    = document.getElementById('excludeRepeat').checked;
    config.excludeCustom    = document.getElementById('excludeCustomChk').checked
        ? document.getElementById('excludeInput').value : '';
    config.wordCount  = clamp(parseInt(document.getElementById('wordCount').value, 10) || 4, 2, 12);
    config.separator  = document.getElementById('separator').value;
    config.capitalize = document.getElementById('capitalizeWords').checked;
    config.addNumber  = document.getElementById('addNumberSuffix').checked;

    document.getElementById('lengthInput').value  = config.length;
    document.getElementById('numbersInput').value = config.numbers;
    document.getElementById('symbolsInput').value = config.symbols;
    document.getElementById('wordCount').value    = config.wordCount;
}

function updateVisibility() {
    const t = config.type;
    const isPhrase = t === 'passphrase';
    const isPIN    = t === 'PIN';
    const isAlpha  = t === 'alphanumeric';

    setDisabled('numbersRow',  isPIN || isPhrase);
    setDisabled('symbolsRow',  isPIN || isAlpha || isPhrase);
    setDisabled('customRow',   isPIN || isPhrase);
    setDisabled('excludeRow',  isPhrase);

    setDisabled('wordCountRow',  !isPhrase);
    setDisabled('separatorRow',  !isPhrase);
    setDisabled('capitalizeRow', !isPhrase);
}

function setDisabled(id, disabled) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.toggle('disabled', disabled);
}

// ── Wheel on number inputs ────────────────────────────────
function addWheel(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('wheel', (e) => {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 1 : -1;
        el.value = clamp((parseInt(el.value, 10) || 0) + delta, +el.min, +el.max);
        syncConfig();
        generate();
    }, { passive: false });
}

// ── History panel (内嵌弹层) ──────────────────────────────
const HIST_NUMBERS = '0123456789';
const HIST_SYMBOLS = '!@#$%^&*()_+-=[]{}|;:,.<>?';

function histCharType(ch) {
    if (HIST_NUMBERS.includes(ch)) return 'number';
    if (HIST_SYMBOLS.includes(ch)) return 'symbol';
    return '';
}

function escHtml(s) {
    return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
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
    return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function renderHistory() {
    if (typeof chrome === 'undefined' || !chrome.storage) return;
    chrome.storage.local.get({ pwHistory: [] }, (data) => {
        const list = (data.pwHistory || []).slice().reverse();
        const container = document.getElementById('histList');
        container.innerHTML = '';

        if (!list.length) {
            container.innerHTML = '<div class="hist-empty">暂无记录，复制密码后自动保存</div>';
            return;
        }

        list.forEach((item, idx) => {
            const realIdx = list.length - 1 - idx;
            const div = document.createElement('div');
            div.className = 'hist-item';
            div.innerHTML = `
                <div class="hist-left">
                    <div class="hist-pw">${renderColoredPw(item.password)}</div>
                    <div class="hist-meta">${formatDate(item.ts)}</div>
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
                    btn.style.borderColor = '#16a34a';
                    setTimeout(() => {
                        btn.textContent = '⎘';
                        btn.style.color = '';
                        btn.style.borderColor = '';
                    }, 1500);
                });
            });

            div.querySelector('.del').addEventListener('click', () => {
                chrome.storage.local.get({ pwHistory: [] }, (d) => {
                    const all = d.pwHistory || [];
                    all.splice(all.length - 1 - idx, 1);
                    chrome.storage.local.set({ pwHistory: all }, renderHistory);
                });
            });

            container.appendChild(div);
        });
    });
}



// ── History save ─────────────────────────────────────────
function saveToHistory(pw) {
    if (typeof chrome === 'undefined' || !chrome.storage) return;
    chrome.storage.local.get({ pwHistory: [] }, (data) => {
        const list = data.pwHistory || [];
        list.push({ password: pw, ts: Date.now() });
        chrome.storage.local.set({ pwHistory: list });
    });
}

// ── Fill password ─────────────────────────────────────────
function fillPassword() {
    if (!currentPassword) return;
    if (typeof chrome === 'undefined' || !chrome.runtime) return;

    chrome.runtime.sendMessage(
        { type: 'FILL_PASSWORD', password: currentPassword },
        (resp) => {
            const btn = document.getElementById('fillBtn');
            const originalText = btn.textContent;
            if (resp && resp.success) {
                btn.textContent = '已填入 ✓';
                btn.style.background = '#16a34a';
                btn.style.borderColor = '#16a34a';
            } else {
                btn.textContent = '未找到输入框';
                btn.style.background = '#dc2626';
                btn.style.borderColor = '#dc2626';
            }
            setTimeout(() => {
                btn.textContent = originalText;
                btn.style.background = '';
                btn.style.borderColor = '';
            }, 2000);
        }
    );
}

// ── Copy with icon feedback ───────────────────────────────
async function copyPassword() {
    if (!currentPassword) return;
    try {
        await navigator.clipboard.writeText(currentPassword);
        saveToHistory(currentPassword);

        const btn      = document.getElementById('copyBtn');
        const defIcon  = btn.querySelector('.copy-default');
        const okIcon   = btn.querySelector('.copy-ok');
        defIcon.style.display = 'none';
        okIcon.style.display  = '';
        btn.style.borderColor = '#16a34a';
        btn.style.color = '#16a34a';
        setTimeout(() => {
            defIcon.style.display = '';
            okIcon.style.display  = 'none';
            btn.style.borderColor = '';
            btn.style.color = '';
        }, 1800);
    } catch (e) { console.error(e); }
}

// ── Dropdown toggle ───────────────────────────────────────
// (removed - 排除现在用 chip 而非下拉菜单)

// ── Event listeners ───────────────────────────────────────
function setupEvents() {
    document.getElementById('fillBtn').addEventListener('click', fillPassword);

    document.getElementById('refreshBtn').addEventListener('click', (e) => {
        const svg = e.currentTarget.querySelector('svg');
        if (svg) {
            svg.classList.remove('spinning');
            // 强制回流触发重新播放动画
            void svg.offsetWidth;
            svg.classList.add('spinning');
            svg.addEventListener('animationend', () => svg.classList.remove('spinning'), { once: true });
        }
        syncConfig();
        generate();
    });

    document.getElementById('copyBtn').addEventListener('click', copyPassword);

    // 历史图标按钮 → 内嵌弹层
    document.getElementById('histBtn').addEventListener('click', () => {
        const panel = document.getElementById('histPanel');
        const isOpen = panel.style.display !== 'none';
        panel.style.display = isOpen ? 'none' : 'flex';
        if (!isOpen) renderHistory();
    });

    // 弹窗标题「历史记录」→ 新标签页打开完整历史页
    document.getElementById('histPageLink').addEventListener('click', (e) => {
        if (typeof chrome !== 'undefined' && chrome.tabs) {
            e.preventDefault();
            chrome.tabs.create({ url: chrome.runtime.getURL('history.html') });
            document.getElementById('histPanel').style.display = 'none';
        }
    });

    document.getElementById('histCloseBtn').addEventListener('click', () => {
        document.getElementById('histPanel').style.display = 'none';
    });

    document.getElementById('histPanel').addEventListener('click', (e) => {
        if (e.target === e.currentTarget) {
            e.currentTarget.style.display = 'none';
        }
    });

    document.getElementById('passwordType').addEventListener('change', (e) => {
        config.type = e.target.value;
        updateVisibility();
        syncConfig();
        generate();  // 类型切换需要完全重新生成
    });

    ['lengthInput', 'numbersInput', 'symbolsInput', 'wordCount'].forEach(id => {
        addWheel(id);
        document.getElementById(id).addEventListener('change', () => { syncConfig(); generate(); });
        document.getElementById(id).addEventListener('keydown', e => {
            if (e.key === 'Enter') { syncConfig(); generate(); }
        });
    });

    ['customInput', 'excludeInput'].forEach(id => {
        document.getElementById(id).addEventListener('input', () => { syncConfig(); generate(); });
    });

    // connectToggle 和 randomCaseToggle 只改排布/大小写，用 reformat
    ['excludeSimilar', 'excludeConfusing', 'excludeRepeat', 'capitalizeWords', 'addNumberSuffix'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('change', () => { syncConfig(); generate(); });
    });

    document.getElementById('connectToggle').addEventListener('change', () => {
        syncConfig();
        reformat();
    });

    document.getElementById('randomCaseToggle').addEventListener('change', () => {
        syncConfig();
        reformat();
    });

    // 排除自定义复选框 → 内联输入框显示/隐藏
    document.getElementById('excludeCustomChk').addEventListener('change', (e) => {
        const inp = document.getElementById('excludeInput');
        inp.style.display = e.target.checked ? 'inline-block' : 'none';
        if (!e.target.checked) inp.value = '';
        syncConfig();
        generate();
    });

    document.getElementById('separator').addEventListener('change', () => { syncConfig(); generate(); });

    // 重排：打乱自定义输入框里的字符顺序
    document.getElementById('shuffleCustomBtn').addEventListener('click', () => {
        const inp = document.getElementById('customInput');
        const chars = Array.from(inp.value);
        if (chars.length < 2) return;
        let out;
        let tries = 0;
        do { out = shuffle(chars.slice()).join(''); tries++; } while (out === inp.value && tries < 8);
        inp.value = out;
        syncConfig();
        generate();
    });

    // 清空历史按钮
    document.getElementById('clearAllBtn').addEventListener('click', () => {
        if (confirm('确定要清空所有历史记录吗？')) {
            if (typeof chrome !== 'undefined' && chrome.storage) {
                chrome.storage.local.set({ pwHistory: [] }, renderHistory);
            }
        }
    });
}

// ── Init ──────────────────────────────────────────────────
function init() {
    document.getElementById('passwordType').value = config.type;
    document.getElementById('lengthInput').value  = config.length;
    document.getElementById('numbersInput').value = config.numbers;
    document.getElementById('symbolsInput').value = config.symbols;
    document.getElementById('wordCount').value    = config.wordCount;
    document.getElementById('separator').value    = config.separator;
    document.getElementById('excludeSimilar').checked = config.excludeSimilar;
    document.getElementById('excludeRepeat').checked  = config.excludeRepeat;
    updateVisibility();
    generate();
    setupEvents();
    if (typeof About !== 'undefined') About.init();
}

document.addEventListener('DOMContentLoaded', init);
