// layout.js — 随机密码的基础字符生成与排布
// 1) 基础字符里尽量避免同类字符（大写 / 小写 / 数字 / 符号）连在一起
// 2) 自定义内容独立于基础字符：输入时实时并入密码；开启“连一起”时整体连在一起、位置随机
// 依赖 popup.js 里的 config / CHARSETS / shuffle / clamp / filterCharset / pickRand / randomizeCaseChar（调用时才用到）

let baseChars = [];   // 不含自定义内容的基础字符
let blockPos;       // 连一起时，自定义内容整体的随机插入位置（0~1）
let customPos = [];   // 每个自定义字符的随机插入位置（0~1），保证输入时其余字符保持不变

function charClass(ch) {
    if (/[A-Z]/.test(ch)) return 'U';
    if (/[a-z]/.test(ch)) return 'L';
    if (/[0-9]/.test(ch)) return 'D';
    return 'S';
}

// 打散字符，使相邻字符尽量不同类；做不到时（某一类过多）才允许相邻
function spreadChars(chars) {
    const groups = { U: [], L: [], D: [], S: [] };
    shuffle(chars.slice()).forEach(c => groups[charClass(c)].push(c));
    const out = [];
    let prev = '';
    for (let rem = chars.length; rem > 0; rem--) {
        const keys = Object.keys(groups).filter(k => groups[k].length > 0);
        let cand = keys.filter(k => k !== prev);
        if (!cand.length) cand = keys;
        const max = Math.max(...cand.map(k => groups[k].length));
        let pick;
        if (max * 2 >= rem) {
            const top = cand.filter(k => groups[k].length === max);
            pick = top[Math.floor(Math.random() * top.length)];
        } else {
            let r = Math.random() * cand.reduce((s, k) => s + groups[k].length, 0);
            pick = cand.find(k => (r -= groups[k].length) < 0) || cand[cand.length - 1];
        }
        out.push(groups[pick].pop());
        prev = pick;
    }
    return out;
}

function genRandomBase() {
    const { length, numbers: numCt, symbols: symCt } = config;
    const nCount = clamp(numCt, 0, length);
    const sCount = clamp(symCt, 0, length - nCount);
    const lCount = Math.max(0, length - nCount - sCount);
    const letters = filterCharset(CHARSETS.lowercase + CHARSETS.uppercase);
    const nums    = filterCharset(CHARSETS.numbers);
    const syms    = filterCharset(CHARSETS.symbols);
    return spreadChars([
        ...pickRand(letters, lCount).map(randomizeCaseChar),
        ...pickRand(nums, nCount),
        ...pickRand(syms, sCount)
    ]);
}

function genAlphaBase() {
    const { length, numbers: numCt } = config;
    const nCount = clamp(numCt, 0, length);
    const lCount = Math.max(0, length - nCount);
    const letters = filterCharset(CHARSETS.lowercase + CHARSETS.uppercase);
    const nums    = filterCharset(CHARSETS.numbers);
    return spreadChars([
        ...pickRand(letters, lCount).map(randomizeCaseChar),
        ...pickRand(nums, nCount)
    ]);
}

function customPosAt(i) {
    if (customPos[i] === undefined) customPos[i] = Math.random();
    return customPos[i];
}

// 把自定义内容并入基础字符：总长度始终等于 config.length
// 连一起：自定义内容作为整体插入到随机位置；否则每个字符各自散落
function composePw() {
    const length = config.length;
    const chars = Array.from(config.custom || '');
    if (!chars.length) return baseChars.slice(0, length).join('');

    const base = baseChars.slice(0, Math.max(0, length - chars.length));

    if (config.connect) {
        if (blockPos === undefined) blockPos = Math.random();
        base.splice(Math.floor(blockPos * (base.length + 1)), 0, ...chars);
        return base.slice(0, length).join('');
    }

    const out = base.slice();
    chars.forEach((ch, i) => {
        const cl = charClass(ch);
        const ok = [];
        for (let p = 0; p <= out.length; p++) {
            const a = p > 0 ? charClass(out[p - 1]) : '';
            const b = p < out.length ? charClass(out[p]) : '';
            if (a !== cl && b !== cl) ok.push(p);
        }
        const f = customPosAt(i);
        const pos = ok.length ? ok[Math.floor(f * ok.length)] : Math.floor(f * (out.length + 1));
        out.splice(pos, 0, ch);
    });
    return out.slice(0, length).join('');
}

function genRandom() {
    baseChars = genRandomBase();
    customPos = [];
    blockPos = undefined;
    return composePw();
}

function genAlphanumeric() {
    baseChars = genAlphaBase();
    customPos = [];
    blockPos = undefined;
    return composePw();
}