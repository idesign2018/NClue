// generator/core.js — 与界面无关的密码生成核心
// popup.js 与页面内极简浮层（inline/inline.js）共用，保证两处算法与配置完全一致。
// 通过全局 NClueCore 暴露，随 manifest 的 content_scripts 一起注入页面。
const NClueCore = (() => {
    const CHARSETS = {
        lowercase: 'abcdefghijklmnopqrstuvwxyz',
        uppercase: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
        numbers: '0123456789',
        symbols: '!@#$%^&*()_+-=[]{}|;:,.<>?'
    };
    const SIMILAR = 'il1Lo0O';
    const CONFUSING = 'il1Lo0O{}[]()|/\\';

    const DEFAULTS = {
        type: 'random',        // random | alphanumeric | PIN | passphrase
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

    function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

    function shuffle(arr) {
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
    }

    function filterCharset(cs, cfg) {
        let s = cs;
        if (cfg.excludeSimilar)   s = s.split('').filter(c => !SIMILAR.includes(c)).join('');
        if (cfg.excludeConfusing) s = s.split('').filter(c => !CONFUSING.includes(c)).join('');
        if (cfg.excludeCustom)    s = s.split('').filter(c => !cfg.excludeCustom.includes(c)).join('');
        return s;
    }

    function pickRand(cs, n, cfg) {
        if (!cs || n <= 0) return [];
        const out = [];
        if (cfg.excludeRepeat) {
            const pool = shuffle(cs.split(''));
            for (let i = 0; i < Math.min(n, pool.length); i++) out.push(pool[i]);
            for (let i = pool.length; i < n; i++) out.push(cs[Math.floor(Math.random() * cs.length)]);
        } else {
            for (let i = 0; i < n; i++) out.push(cs[Math.floor(Math.random() * cs.length)]);
        }
        return out;
    }

    function randomizeCaseChar(ch, cfg) {
        if (!cfg.randomCase) return ch;
        if (!/[a-z]/i.test(ch)) return ch;
        return Math.random() < 0.5 ? ch.toUpperCase() : ch.toLowerCase();
    }

    function charClass(ch) {
        if (/[A-Z]/.test(ch)) return 'U';
        if (/[a-z]/.test(ch)) return 'L';
        if (/[0-9]/.test(ch)) return 'D';
        return 'S';
    }

    // 打散字符，使相邻字符尽量不同类
    function spreadChars(chars) {
        const groups = { U: [], L: [], D: [], S: [] };
        shuffle(chars.slice()).forEach(c => groups[charClass(c)].push(c));
        const out = [];
        let prev = '';
        for (let rem = chars.length; rem > 0; rem--) {
            const keys = Object.keys(groups).filter(k => groups[k].length > 0);
            if (!keys.length) break;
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

    // 自定义内容并入：连一起时整体插入，否则逐字符散落
    function compose(baseChars, cfg) {
        const chars = Array.from(cfg.custom || '');
        const length = cfg.length;
        if (!chars.length) return baseChars.slice(0, length).join('');

        const base = baseChars.slice(0, Math.max(0, length - chars.length));
        if (cfg.connect) {
            base.splice(Math.floor(Math.random() * (base.length + 1)), 0, ...chars);
            return base.slice(0, length).join('');
        }

        const out = base.slice();
        chars.forEach((ch) => {
            const cl = charClass(ch);
            const ok = [];
            for (let p = 0; p <= out.length; p++) {
                const a = p > 0 ? charClass(out[p - 1]) : '';
                const b = p < out.length ? charClass(out[p]) : '';
                if (a !== cl && b !== cl) ok.push(p);
            }
            const f = Math.random();
            const pos = ok.length ? ok[Math.floor(f * ok.length)] : Math.floor(f * (out.length + 1));
            out.splice(pos, 0, ch);
        });
        return out.slice(0, length).join('');
    }

    function genRandom(cfg) {
        const nCount = clamp(cfg.numbers, 0, cfg.length);
        const sCount = clamp(cfg.symbols, 0, cfg.length - nCount);
        const lCount = Math.max(0, cfg.length - nCount - sCount);
        const letters = filterCharset(CHARSETS.lowercase + CHARSETS.uppercase, cfg);
        const nums    = filterCharset(CHARSETS.numbers, cfg);
        const syms    = filterCharset(CHARSETS.symbols, cfg);
        const base = spreadChars([
            ...pickRand(letters, lCount, cfg).map(c => randomizeCaseChar(c, cfg)),
            ...pickRand(nums, nCount, cfg),
            ...pickRand(syms, sCount, cfg)
        ]);
        return compose(base, cfg);
    }

    function genAlphanumeric(cfg) {
        const nCount = clamp(cfg.numbers, 0, cfg.length);
        const lCount = Math.max(0, cfg.length - nCount);
        const letters = filterCharset(CHARSETS.lowercase + CHARSETS.uppercase, cfg);
        const nums    = filterCharset(CHARSETS.numbers, cfg);
        const base = spreadChars([
            ...pickRand(letters, lCount, cfg).map(c => randomizeCaseChar(c, cfg)),
            ...pickRand(nums, nCount, cfg)
        ]);
        return compose(base, cfg);
    }

    function genPIN(cfg) {
        return pickRand(filterCharset(CHARSETS.numbers, cfg), cfg.length, cfg).join('');
    }

    function genPassphrase(cfg) {
        const words = (typeof WORDLIST !== 'undefined' && WORDLIST.length) ? WORDLIST : ['apple'];
        const out = [];
        for (let i = 0; i < cfg.wordCount; i++) {
            let w = words[Math.floor(Math.random() * words.length)];
            if (cfg.capitalize) w = w.charAt(0).toUpperCase() + w.slice(1);
            if (cfg.randomCase) w = w.split('').map(c => Math.random() < 0.5 ? c.toUpperCase() : c).join('');
            out.push(w);
        }
        let phrase = out.join(cfg.separator);
        if (cfg.addNumber) phrase += Math.floor(Math.random() * 900 + 100);
        return phrase;
    }

    function generate(overrides) {
        const cfg = Object.assign({}, DEFAULTS, overrides || {});
        switch (cfg.type) {
            case 'alphanumeric': return genAlphanumeric(cfg);
            case 'PIN':          return genPIN(cfg);
            case 'passphrase':   return genPassphrase(cfg);
            default:             return genRandom(cfg);
        }
    }

    function charType(ch) {
        if (CHARSETS.numbers.includes(ch)) return 'number';
        if (CHARSETS.symbols.includes(ch)) return 'symbol';
        return 'letter';
    }

    return { CHARSETS, DEFAULTS, generate, charType, clamp };
})();

// 挂到 window：content script 的每个文件同处一个隔离世界，但跨文件按名引用仍需显式导出，
// 这样其它模块也能在运行时做能力探测。
if (typeof window !== 'undefined') window.NClueCore = NClueCore;
