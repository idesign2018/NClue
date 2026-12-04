// inline/target.js — 识别「密码类输入框」并给出图标的候选位置
// 与 background.js 的 looksLikePassword 判定保持一致，避免两处规则漂移。
//
// 关于「避让其它密码管理器图标」的难点（实测结论）：
//   1Password 把容器（<div class="op-icons locked"><i class="icon lock"></i>…</div>）
//   直接挂在 body 下，用 JS 定位覆盖到输入框右侧，且常带 pointer-events:none。
//   因此三种常规手段全部失效：
//     · DOM 邻近扫描 —— 它在 body 下，离输入框可能隔好几层，够不到
//     · elementsFromPoint —— pointer-events:none 的元素不参与命中测试，被完全跳过
//     · 按类名查（div.icons）—— 实际类名不稳定（.icons / .op-icons / 加哈希），会漏
//   所以这里改用「几何扫描」：遍历 body/html 的直接子元素及其子树，
//   只要某个小元素的位置与输入框区域重叠，就认为该处已被占用。
const InlineTarget = (() => {
    const ATTR_HINTS = ['placeholder', 'name', 'id', 'ng-model', 'autocomplete', 'data-name'];
    const KEYWORDS = /password|passwd|pwd|密码|口令/i;

    const ICON_SIZE = 24;         // 与 inline.css 的 .nc-icon 尺寸一致
    const ADORN_MAX = 96;         // 小控件尺寸上限（框内图标、密码管理器小球）
    const ADORN_BAND = 10;        // 判定「贴着输入框」的上下容差
    const CLEARANCE = 4;          // 与占位控件之间保留的间隙
    const SAMPLE_STEP = 10;       // 坐标采样步长（px）
    const SCAN_BUDGET = 4000;     // 单次扫描的元素数量上限，避免大页面卡顿

    // 来自父框架的实测矩形（跨域 iframe 场景：1Password 的胶囊在父文档里，
    // 本 frame 的 DOM 和 elementFromPoint 都看不到，只能由父框架测量后回传）。
    let externalRects = [];

    function setExternalRects(rects) {
        externalRects = Array.isArray(rects) ? rects.filter(r => r && r.right > r.left && r.bottom > r.top) : [];
    }

    function hintText(el) {
        return ATTR_HINTS
            .map(a => el.getAttribute && el.getAttribute(a))
            .filter(Boolean)
            .join(' ');
    }

    // 密码类输入框：type=password，或 type=text 但属性里带密码语义（如易企秀 onfocus 才转 password）
    function isPasswordField(el) {
        if (!el || el.tagName !== 'INPUT') return false;
        const type = (el.type || '').toLowerCase();
        if (type === 'password') return true;
        if (type !== 'text' && type !== '') return false;
        return KEYWORDS.test(hintText(el));
    }

    function visible(el) {
        if (!el || !el.isConnected || el.disabled || el.readOnly) return false;
        if (el.getClientRects().length === 0) return false;
        return getComputedStyle(el).visibility !== 'hidden';
    }

    function overlaps(a, b) {
        return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    }

    // 密码管理器控件的名称特征。
    // 注意：不能把裸的 icon / icons 当成特征——Element UI 的 el-icon、el-input__icon
    // 会被误判（实测 beyondnetwork 站点的左侧锁图标就是这样被当成占用物，
    // 进而把我们的图标推到输入框左外侧）。因此只认厂商名与专用前缀。
    const PM_NAME_RE = /(1password|op-icons|onepassword|bitwarden|lastpass|dashlane|keeper|nordpass|enpass|proton-?pass|roboform)/i;

    const PM_ATTRS = ['data-1p-ignore', 'data-1p-shadow', 'data-bitwarden-watching', 'data-lastpass-icon-root', 'data-dashlane-rid'];

    // 密码管理器注入的「宿主元素」：通常是自定义元素，尺寸为 0×0，
    // 真正的胶囊图标在它的 closed shadow root 里（外部脚本读不到，elementFromPoint 也探不到）。
    // 实测 1Password：<com-1password-button> rect 为 0×0，shadowRoot 为 null。
    const PM_HOST_TAGS = /^(com-1password|com-bitwarden|com-lastpass)/i;
    const PM_HOST_IDS = ['1p-menu-live-region', '1p-inline-render'];

    function looksLikePmWidget(node) {
        if (!node || node.nodeType !== 1) return false;

        if (PM_HOST_TAGS.test(node.tagName || '')) return true;
        for (const id of PM_HOST_IDS) {
            if (node.id === id) return true;
        }

        const cls = typeof node.className === 'string' ? node.className : '';
        if (cls && PM_NAME_RE.test(cls)) return true;

        for (const a of PM_ATTRS) {
            if (node.hasAttribute && node.hasAttribute(a)) return true;
        }

        // 引用扩展协议资源，基本可断定来自其它扩展
        if (node.querySelector) {
            if (node.querySelector('[style*="chrome-extension://"]')) return true;
        }
        try {
            const cs = getComputedStyle(node);
            if (cs.backgroundImage && cs.backgroundImage.includes('chrome-extension://')) return true;
        } catch (e) { /* 忽略 */ }

        return false;
    }

    // 页面上是否存在已知的密码管理器（不管它的图标此刻是否可见）。
    // 1Password 的元素是 0×0 宿且 closed shadow，几何上无法测量，
    // 但只要它的宿主元素存在，就说明该站点装了 1Password、聚焦后会冒出胶囊图标。
    // pmFlag 来自后台广播：父框架检测到 1Password 后通知本 frame
    // （1Password 常把按钮渲染在顶层文档、悬浮在跨域 iframe 之上）。
    let pmFlag = false;

    function setPmFlag() { pmFlag = true; }

    function hasPmExtension() {
        if (pmFlag) return true;
        const sels = [
            'com-1password-button',
            'com-1password-menu',
            '#1p-menu-live-region',
            '[data-1p-ignore]',
            '[data-bitwarden-watching]',
            '[data-lastpass-icon-root]'
        ];
        for (const sel of sels) {
            try {
                if (document.querySelector(sel)) return true;
            } catch (e) { /* 跳过不可用的选择器 */ }
        }
        return false;
    }

    // 在一段区域内做「能探到的」密码管理器浮层测量（本 frame 的视口坐标）。
    // 1Password 的 com-1password-button 虽然自身是 0×0（内容在 closed shadow 里），
    // 但它常 pointer-events: auto，所以 elementFromPoint 能返回它 ——
    // 逐点扫描就能把它实际占据的区域量出来，不必靠猜的固定预留。
    // 父框架也可以用它来测「悬浮在 iframe 之上」的胶囊，再把结果回传给 iframe。
    function pmRectsNear(box) {
        const boxes = [];
        const seen = new Set();

        const isPmHost = (n) => {
            if (!n || n.nodeType !== 1) return false;
            const tag = n.tagName || '';
            if (PM_HOST_TAGS.test(tag)) return true;
            for (const id of PM_HOST_IDS) if (n.id === id) return true;
            const cls = typeof n.className === 'string' ? n.className : '';
            if (cls && PM_NAME_RE.test(cls)) return true;
            for (const a of PM_ATTRS) if (n.hasAttribute && n.hasAttribute(a)) return true;
            return false;
        };

        const x0 = Math.max(0, box.left);
        const x1 = Math.min(window.innerWidth, box.right);
        const y0 = Math.max(0, box.top);
        const y1 = Math.min(window.innerHeight, box.bottom);

        for (let x = x0; x <= x1; x += 3) {
            for (let y = y0; y <= y1; y += 3) {
                const stack = document.elementsFromPoint(x, y);
                for (const n of stack) {
                    if (!isPmHost(n)) continue;
                    boxes.push({ node: n, hit: { x, y } });
                }
            }
        }

        // 按宿主聚合命中点，得到实际覆盖区域
        const byNode = new Map();
        for (const b of boxes) {
            if (!byNode.has(b.node)) byNode.set(b.node, []);
            byNode.get(b.node).push(b);
        }

        const out = [];
        for (const [node, hits] of byNode) {
            let l = Infinity, r = -Infinity, t = Infinity, bo = -Infinity;
            const rect = node.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0) {
                l = rect.left; r = rect.right; t = rect.top; bo = rect.bottom;
            } else {
                for (const h of hits) {
                    l = Math.min(l, h.hit.x);
                    r = Math.max(r, h.hit.x);
                    t = Math.min(t, h.hit.y);
                    bo = Math.max(bo, h.hit.y);
                }
                // 命中点只是采样，向外补一点余量
                l -= 4; r += 4; t -= 2; bo += 2;
            }
            out.push({ left: l, right: r, top: t, bottom: bo, node, isPm: true });
        }
        return out;
    }

    function pmHitRects(field) {
        return pmRectsNear(field.getBoundingClientRect());
    }

    // 收集与输入框区域重叠的「占位控件」矩形。
    // 主要靠几何位置判定，名称只用来放宽尺寸上限。
    function occupiedRects(el) {
        const fieldRect = el.getBoundingClientRect();
        const found = [];
        const seen = new Set();
        let budget = SCAN_BUDGET;

        // 判定区域：输入框矩形，上下各留一点容差，左右放宽到整个输入框宽度
        const band = {
            left: fieldRect.left - ADORN_MAX,
            right: fieldRect.right + ADORN_MAX,
            top: fieldRect.top - ADORN_BAND,
            bottom: fieldRect.bottom + ADORN_BAND
        };

        function isOurs(node) {
            if (node.hasAttribute && node.hasAttribute('data-nclue-inline')) return true;
            return !!(node.closest && node.closest('[data-nclue-inline]'));
        }

        function consider(node) {
            if (budget <= 0) return;
            if (!node || node.nodeType !== 1) return;
            if (node === el || node.contains(el) || el.contains(node)) return;
            if (isOurs(node)) return;
            if (seen.has(node)) return;
            seen.add(node);
            budget--;

            const r = node.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) return;

            const isPm = looksLikePmWidget(node);
            // 尺寸上限：普通控件严格，密码管理器控件放宽（胶囊形按钮可能更宽）
            const maxW = isPm ? 240 : ADORN_MAX;
            const maxH = isPm ? 120 : ADORN_MAX;
            if (r.width > maxW || r.height > maxH) return;

            // 必须与输入框垂直方向重叠（框内或紧贴上下边缘）
            if (!(r.top < fieldRect.bottom + ADORN_BAND && r.bottom > fieldRect.top - ADORN_BAND)) return;
            // 必须落在输入框左右范围内（略放宽）
            if (!overlaps(r, band)) return;
            // 密码管理器控件允许压在输入框左半侧；普通控件只关心右半侧
            if (!isPm && r.right < fieldRect.left + fieldRect.width / 2) return;

            const cs = getComputedStyle(node);
            if (cs.visibility === 'hidden' || cs.display === 'none' || cs.opacity === '0') return;

            found.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom, node, isPm });
        }

        // ① 覆盖层扫描（关键）：遍历 body / html 的直接子元素及其子树。
        //    1Password 这类扩展容器通常就挂在这里，靠 DOM 邻近永远够不到。
        const roots = [];
        for (const parent of [document.body, document.documentElement]) {
            if (!parent) continue;
            for (const child of parent.children) roots.push(child);
        }

        for (const root of roots) {
            consider(root);
            if (!root.querySelectorAll || budget <= 0) continue;
            // 只在小控件范围内递归，跳过明显的大容器内部（节省预算）
            const r = root.getBoundingClientRect();
            const farAway = r.right < band.left || r.left > band.right ||
                            r.bottom < band.top || r.top > band.bottom;
            if (farAway) continue;
            root.querySelectorAll('*').forEach(consider);
        }

        // ② DOM 邻近：兄弟节点 + 向上 3 层（站点把图标放在输入框旁边的常见写法）
        let sib = el.nextElementSibling;
        for (let i = 0; i < 4 && sib; i++) {
            consider(sib);
            if (sib.querySelectorAll) sib.querySelectorAll('*').forEach(consider);
            sib = sib.nextElementSibling;
        }
        sib = el.previousElementSibling;
        for (let i = 0; i < 2 && sib; i++) {
            consider(sib);
            if (sib.querySelectorAll) sib.querySelectorAll('*').forEach(consider);
            sib = sib.previousElementSibling;
        }
        let wrap = el.parentElement;
        for (let depth = 0; depth < 3 && wrap; depth++) {
            if (wrap === document.body || wrap === document.documentElement) break;
            consider(wrap);
            if (wrap.querySelectorAll) wrap.querySelectorAll('*').forEach(consider);
            wrap = wrap.parentElement;
        }

        // ③ 坐标采样：处理 pointer-events:auto 的覆盖层（elementsFromPoint 能看到它们）
        const x0 = Math.max(0, fieldRect.left);
        const x1 = Math.min(window.innerWidth, fieldRect.right);
        const y0 = Math.max(0, fieldRect.top);
        const y1 = Math.min(window.innerHeight, fieldRect.bottom);

        for (let x = x0; x <= x1; x += SAMPLE_STEP) {
            for (let y = y0; y <= y1; y += SAMPLE_STEP) {
                const stack = document.elementsFromPoint(x, y);
                for (const node of stack) consider(node);
            }
        }

        return found;
    }

    function clampToViewport(pos, vw, vh) {
        return {
            left: Math.max(4, Math.min(pos.left, vw - ICON_SIZE - 4)),
            top: Math.max(4, Math.min(pos.top, vh - ICON_SIZE - 4)),
            width: ICON_SIZE,
            height: ICON_SIZE,
            outside: !!pos.outside
        };
    }

    // 只有「胶囊/小按钮」尺寸的方块才算需要避让的占位物。
    // 这一步是整个通用性的关键：1Password 的 com-1password-menu 是铺满视口的元素
    // （实测 1697×2032），它的「建议密码」下拉面板也是宽矩形 ——
    // 若把它们当成占位物，输入框内所有位置都会被判为被占，图标就被挤到最左边。
    const BLOCK_MAX_W = 150;   // 胶囊展开后约 78px，留出余量
    const BLOCK_MAX_H = 56;
    const BLOCK_BAND = 14;     // 与输入框中心线的允许偏移

    function blockingRects(el) {
        const fr = el.getBoundingClientRect();
        const out = [];
        const seen = new Set();

        const add = (b) => {
            if (!b) return;
            const w = b.right - b.left;
            const h = b.bottom - b.top;
            if (w <= 0 || h <= 0) return;
            if (w > BLOCK_MAX_W || h > BLOCK_MAX_H) return;          // 下拉面板 / 菜单宿主：忽略
            const cy = (b.top + b.bottom) / 2;
            if (cy < fr.top - BLOCK_BAND || cy > fr.bottom + BLOCK_BAND) return;  // 必须同一水平线
            if (b.right < fr.left + fr.width * 0.35) return;         // 只关心右半侧
            const key = Math.round(b.left) + ':' + Math.round(b.right) + ':' + Math.round(b.top);
            if (seen.has(key)) return;
            seen.add(key);
            out.push({ left: b.left, right: b.right, top: b.top, bottom: b.bottom });
        };

        for (const r of occupiedRects(el)) add(r);
        for (const r of pmHitRects(el)) add(r);
        for (const r of externalRects) add(r);
        return out;
    }

    // 候选位置：从「框内最右」开始向左逐个槽位试，全部被占才退到框外右侧，
    // 最后才是上方/下方。**永远不会跑到输入框左侧**——那是最难看、最不像话的位置。
    function iconCandidates(el, blocks) {
        const r = el.getBoundingClientRect();
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const size = ICON_SIZE;
        const inner = 3;
        const midY = r.top + (r.height - size) / 2;
        const base = r.right - size - inner;
        const minX = r.left + inner;
        const list = blocks || blockingRects(el);

        const overlaps = (x, y) => {
            const box = { left: x, right: x + size, top: y, bottom: y + size };
            return list.some(o => box.left < o.right && box.right > o.left && box.top < o.bottom && box.bottom > o.top);
        };

        const slot = size + CLEARANCE;
        const raw = [];

        // ① 框内从右往左
        for (let x = base; x >= minX; x -= slot) {
            raw.push({ left: x, top: midY });
        }
        // ② 框外右侧（框内都被占时的首选退路，仍然在右边）
        raw.push({ left: r.right + 4, top: midY, outside: true });
        // ③ 框外上方 / 下方（贴着右端，极窄场景）
        raw.push({ left: base, top: r.top - size - 4, outside: true });
        raw.push({ left: base, top: r.bottom + 4, outside: true });

        // 优先返回完全空闲的槽位；都被占时按原顺序（最右优先）
        const free = raw.filter(p => !overlaps(p.left, p.top));
        const ordered = free.length ? free : raw;
        return ordered.map(p => clampToViewport(p, vw, vh));
    }

    return { isPasswordField, visible, iconCandidates, blockingRects, occupiedRects, pmHitRects, pmRectsNear, looksLikePmWidget, hasPmExtension, setPmFlag, setExternalRects, ICON_SIZE };
})();

if (typeof window !== 'undefined') window.InlineTarget = InlineTarget;
