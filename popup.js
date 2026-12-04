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
        // 池子用完后（如 200 位长度）补充重复字符，保证长度够用
        for (let i = pool.length; i < n; i++) result.push(cs[Math.floor(Math.random() * cs.length)]);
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
// genRandom / genAlphanumeric 见 generator/layout.js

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
    const sep = separator;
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

// 弹窗最高 600px：密码框先随内容长高，到上限后在框内滚动（滚动条隐藏），保证下方“排除”等内容完整显示
function fitPasswordBox() {
    const box = document.getElementById('passwordInput');
    const wrap = document.querySelector('.container');
    if (!box || !wrap) return;
    box.style.maxHeight = 'none';
    const room = 596 - (wrap.offsetHeight - box.offsetHeight);
    box.style.maxHeight = Math.max(42, room) + 'px';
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
    fitPasswordBox();
}

// 全新随机生成（仅刷新按钮调用）
function generate() {
    currentPassword = generatePassword();
    renderPassword(currentPassword);
}

// 仅重新排布当前密码（连一起 / 自定义内容 / 大小写变化时调用，不重新生成基础字符）
function reformat() {
    if (!currentPassword) { generate(); return; }

    // 随机密码 / 字母+数字：基础字符保持不变，自定义内容实时并入
    if (config.type === 'random' || config.type === 'alphanumeric') {
        if (!baseChars.length) { generate(); return; }
        if (config.randomCase) baseChars = spreadChars(baseChars.map(randomizeCaseChar));
        currentPassword = composePw();
        renderPassword(currentPassword);
        return;
    }

    // 口令短语 / PIN：只处理大小写
    currentPassword = currentPassword.split('').map(ch => {
        if (config.randomCase && /[a-z]/i.test(ch)) {
            return Math.random() < 0.5 ? ch.toUpperCase() : ch.toLowerCase();
        }
        return ch;
    }).join('');
    renderPassword(currentPassword);
}
// ── Sync UI → config ──────────────────────────────────────
// 读取数字输入框：0 是有效值（只有为空或非数字时才用默认值）
function intOr(id, def) {
    const v = parseInt(document.getElementById(id).value, 10);
    return isNaN(v) ? def : v;
}

// 重排：重新打乱基础字符的排列，并重新随机自定义内容的位置（连一起时整体换位置）
function reshufflePw() {
    if (config.type !== 'random' && config.type !== 'alphanumeric') return;
    if (!baseChars.length) { generate(); return; }
    baseChars = spreadChars(baseChars);
    customPos = [];
    blockPos = undefined;
    currentPassword = composePw();
    renderPassword(currentPassword);
}

function syncConfig() {
    config.length  = clamp(parseInt(document.getElementById('lengthInput').value,  10) || 16, 4,  200);
    config.numbers = clamp(intOr('numbersInput', 5), 0, 32);
    config.symbols = clamp(intOr('symbolsInput', 6), 0, 32);
    config.custom  = (config.type === 'random' || config.type === 'alphanumeric') ? document.getElementById('customInput').value : '';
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

    saveConfig();
}

// 配置持久化：页面内极简浮层（inline/inline.js）读取同一份配置，两处生成结果规则一致
let saveConfigTimer = null;
function saveConfig() {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) return;
    clearTimeout(saveConfigTimer);
    saveConfigTimer = setTimeout(() => {
        chrome.storage.local.set({ config: Object.assign({}, config) });
    }, 250);
}

// 打开弹窗时读回上次的配置
function loadConfig(cb) {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) { cb(); return; }
    chrome.storage.local.get({ config: null }, (data) => {
        if (data && data.config && typeof data.config === 'object') {
            config = Object.assign(config, data.config);
        }
        cb();
    });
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

// 历史弹层的渲染与保存见 history/history-panel.js

// ── Fill password ─────────────────────────────────────────
// 点击「使用」：先复制到剪贴板（无论能否填入），再填入页面；
// 填入成功 → 历史标记「已使用」；未找到输入框 → 历史标记「待使用」，可在历史中手动切换
let fillResetTimer = null;
function fillPassword() {
    if (!currentPassword) return;
    const pw = currentPassword;
    const copied = navigator.clipboard.writeText(pw).catch(e => console.error(e));
    const btn = document.getElementById('fillBtn');

    const show = (text, color) => {
        btn.textContent = text;
        btn.style.background = color;
        btn.style.borderColor = color;
        clearTimeout(fillResetTimer);
        fillResetTimer = setTimeout(() => {
            btn.textContent = '使用';
            btn.style.background = '';
            btn.style.borderColor = '';
        }, 2000);
    };
    const fail = () => {
        copied.then(() => saveToHistory(pw, { pending: true }));
        show('未找到输入框 · 已复制', '#dc2626');
    };

    if (typeof chrome === 'undefined' || !chrome.runtime) { fail(); return; }
    chrome.runtime.sendMessage({ type: 'FILL_PASSWORD', password: pw }, (resp) => {
        void chrome.runtime.lastError;
        if (resp && resp.success) {
            copied.then(() => saveToHistory(pw, { used: true }));
            show(resp.filled > 1 ? '已填入 ×' + resp.filled + ' ✓' : '已填入 ✓', '#16a34a');
        } else {
            fail();
        }
    });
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

    ['excludeInput'].forEach(id => {
        document.getElementById(id).addEventListener('input', () => { syncConfig(); generate(); });
    });

    // connectToggle 和 randomCaseToggle 只改排布/大小写，用 reformat
    ['excludeSimilar', 'excludeConfusing', 'excludeRepeat', 'capitalizeWords', 'addNumberSuffix'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('change', () => { syncConfig(); generate(); });
    });

    document.getElementById('connectToggle').addEventListener('change', () => {
        syncConfig();
        customPos = [];
        blockPos = undefined;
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

    // 重排：打乱自定义内容的字符顺序并重新分布位置（连一起时保持自定义内容整体连在一起）
    document.getElementById('shuffleCustomBtn').addEventListener('click', () => {
        const inp = document.getElementById('customInput');
        const chars = Array.from(inp.value);
        if (chars.length > 1) {
            let out;
            let tries = 0;
            do { out = shuffle(chars.slice()).join(''); tries++; } while (out === inp.value && tries < 8);
            inp.value = out;
        }
        syncConfig();
        reshufflePw();
    });

    // 自定义内容：输入时实时并入当前密码，其余字符保持不变
    document.getElementById('customInput').addEventListener('input', () => {
        syncConfig();
        reformat();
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
    // 先读回上次配置，再渲染，避免闪一下默认值
    loadConfig(() => {
        document.getElementById('passwordType').value = config.type;
        document.getElementById('lengthInput').value  = config.length;
        document.getElementById('numbersInput').value = config.numbers;
        document.getElementById('symbolsInput').value = config.symbols;
        document.getElementById('wordCount').value    = config.wordCount;
        document.getElementById('separator').value    = config.separator;
        document.getElementById('excludeSimilar').checked = config.excludeSimilar;
        document.getElementById('excludeRepeat').checked  = config.excludeRepeat;
        document.getElementById('connectToggle').checked     = !!config.connect;
        document.getElementById('randomCaseToggle').checked  = !!config.randomCase;
        document.getElementById('excludeConfusing').checked  = !!config.excludeConfusing;
        document.getElementById('excludeCustomChk').checked  = !!config.excludeCustom;
        document.getElementById('capitalizeWords').checked   = !!config.capitalize;
        document.getElementById('addNumberSuffix').checked   = !!config.addNumber;
        if (config.excludeCustom) {
            document.getElementById('excludeInput').value = config.excludeCustom;
            document.getElementById('excludeInput').style.display = 'inline-block';
        }
        if (config.custom) document.getElementById('customInput').value = config.custom;
        updateVisibility();
        generate();
        setupEvents();
        if (typeof About !== 'undefined') About.init();
    });
}

document.addEventListener('DOMContentLoaded', init);
