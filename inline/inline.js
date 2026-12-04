// inline/inline.js — 页内入口：在密码输入框右侧显示品牌图标，点击打开极简浮层
// 依赖：generator/core.js（NClueCore）、inline/target.js（InlineTarget）、inline/panel.js（InlinePanel）
// 配置与历史与工具栏弹窗共用 chrome.storage，两处行为保持一致。
//
// 结构说明（关键）：
// - 图标与浮层各用一个 **精确尺寸** 的 fixed 宿主，内部元素用绝对定位填满宿主。
// - 不能用一个 0x0 或铺满视口的宿主去承载溢出内容：
//   closed shadow 下溢出部分无法被真实鼠标命中，命中测试只会返回宿主自身。
(function () {
    const HOST_ATTR = 'data-nclue-inline';
    const ICON_SIZE = 24;

    // 代次标记：扩展重载会在同一页面再执行一次本脚本，而旧实例的定时器仍在跑。
    // 旧实例只要发现代次变了就彻底停手，避免两个图标互相抢位置（表现为位置反复跳动）。
    const MY_GEN = (window.__nclueGen = (window.__nclueGen || 0) + 1);
    function stale() { return window.__nclueGen !== MY_GEN; }

    // 幂等：扩展重载 / 脚本重复执行时，先清掉所有旧宿主。
    // 不能只清「没有 alive 标记」的——旧实例也有标记，会残留成第二个图标，
    // 两个实例各写各的坐标，表现为图标在两个位置之间反复跳动。
    function purgeStaleHosts() {
        document.querySelectorAll('[' + HOST_ATTR + ']').forEach((el) => el.remove());
    }
    purgeStaleHosts();

    if (window.__nclueInlineLoaded) return;
    window.__nclueInlineLoaded = true;

    let iconHost = null;      // 图标宿主（24x24）
    let iconShadow = null;
    let iconEl = null;

    let panelHost = null;     // 浮层宿主（与浮层同尺寸）
    let panelShadow = null;
    let panelEl = null;
    let pwEl = null;
    let histListEl = null;
    let histCountEl = null;

    let anchorField = null;   // 当前图标所依附的输入框
    let currentPassword = '';
    let panelOpen = false;
    let hideTimer = null;
    let resetTimer = null;
    let lastFocused = null;
    let styleReady = false;

    // 聚焦后的短暂复查计时器（几何稳定即停）
    let settleTimer = null;

    // ── 配置 / 生成 ───────────────────────────────────────────
    function loadConfig(cb) {
        if (typeof chrome === 'undefined' || !chrome.storage) { cb({}); return; }
        chrome.storage.local.get({ config: null }, (data) => cb(data.config || {}));
    }

    function generate() {
        loadConfig((cfg) => {
            currentPassword = NClueCore.generate(cfg);
            if (pwEl) InlinePanel.renderPw(pwEl, currentPassword);
        });
    }

    // ── 历史 ────────────────────────────────────────────────
    function loadHistory(cb) {
        if (typeof chrome === 'undefined' || !chrome.storage) { cb([]); return; }
        chrome.storage.local.get({ pwHistory: [] }, (data) => cb(data.pwHistory || []));
    }

    function saveToHistory(pw, opts) {
        if (typeof chrome === 'undefined' || !chrome.storage) return;
        const used = !!(opts && opts.used);
        const pending = !!(opts && opts.pending);
        loadHistory((list) => {
            const hit = list.findIndex(it => it.password === pw);
            const it = hit >= 0 ? list.splice(hit, 1)[0] : { password: pw };
            it.ts = Date.now();
            if (used) { it.used = true; delete it.pending; }
            else if (pending && !it.used) it.pending = true;
            list.push(it);
            chrome.storage.local.set({ pwHistory: list }, () => {
                // 历史条目变了，浮层高度可能变化：渲染后重新定位
                renderHistory(() => { if (panelOpen) placePanel(); });
            });
        });
    }

    // done：历史渲染完成（storage 是异步的）后回调，用于重新量浮层高度
    function renderHistory(done) {
        if (!histListEl) { if (done) done(); return; }
        loadHistory((list) => {
            InlinePanel.renderHistory(histListEl, histCountEl, list, (pw) => {
                currentPassword = pw;
                InlinePanel.renderPw(pwEl, pw);
                fill(pw);
            });
            if (done) done();
        });
    }

    // ── 填入 ────────────────────────────────────────────────
    function fill(pw) {
        if (!pw) return;
        const useBtn = panelEl && panelEl.querySelector('[data-act="use"]');
        const show = (text, cls) => {
            if (!useBtn) return;
            useBtn.textContent = text;
            useBtn.classList.remove('ok', 'fail');
            if (cls) useBtn.classList.add(cls);
            clearTimeout(resetTimer);
            resetTimer = setTimeout(() => {
                useBtn.textContent = '使用';
                useBtn.classList.remove('ok', 'fail');
            }, 2000);
        };

        if (typeof chrome === 'undefined' || !chrome.runtime) {
            navigator.clipboard.writeText(pw).catch(() => {});
            saveToHistory(pw, { pending: true });
            show('已复制', 'fail');
            return;
        }

        // 把目标框登记为「最后聚焦输入框」，background 在该 frame 内以 tracked 模式填充时依赖它
        if (anchorField && anchorField.isConnected) {
            window.__lastFocusedInput = anchorField;
        }

        chrome.runtime.sendMessage({
            type: 'FILL_PASSWORD',
            password: pw,
            frameScoped: true
        }, (resp) => {
            void chrome.runtime.lastError;
            if (resp && resp.success) {
                saveToHistory(pw, { used: true });
                show(resp.filled > 1 ? '已填入 ×' + resp.filled : '已填入', 'ok');
            } else {
                navigator.clipboard.writeText(pw).catch(() => {});
                saveToHistory(pw, { pending: true });
                show('未找到输入框 · 已复制', 'fail');
            }
        });
    }

    // ── 资源 ────────────────────────────────────────────────
    function assetUrl(path) {
        try { return chrome.runtime.getURL(path); } catch (e) { return null; }
    }

    // 品牌图标：优先 SVG，失败退回 PNG
    function brandIcon() {
        const img = document.createElement('img');
        img.className = 'nc-brand';
        img.alt = '';
        img.decoding = 'async';
        img.draggable = false;
        const svgUrl = assetUrl('icons/icon.svg');
        const pngUrl = assetUrl('icons/icon48.png');
        img.src = svgUrl || pngUrl || '';
        img.addEventListener('error', () => {
            if (pngUrl && img.src !== pngUrl) img.src = pngUrl;
        }, { once: true });
        return img;
    }

    // 样式表：优先 <link>，被站点 CSP 拦截时退回内联 <style>
    function loadStyles(root) {
        const url = assetUrl('inline/inline.css');
        if (!url) return;
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = url;
        link.dataset.ncCss = '1';
        link.addEventListener('error', () => {
            fetch(url)
                .then(r => r.text())
                .then((text) => {
                    if (root.querySelector('style[data-nc-css]')) return;
                    const style = document.createElement('style');
                    style.dataset.ncCss = '1';
                    style.textContent = text;
                    root.insertBefore(style, link);
                })
                .catch(() => {});
        }, { once: true });
        root.appendChild(link);
    }

    function hostCss(extra) {
        return [
            'all:initial',
            'position:fixed',
            'box-sizing:border-box',
            'z-index:2147483647',
            'pointer-events:auto',
            'overflow:visible',
            extra || ''
        ].join(';') + ';';
    }

    // ── 图标宿主 ────────────────────────────────────────────
    function ensureIconHost() {
        if (iconHost && iconHost.isConnected) return;
        if (iconHost) iconHost.remove();

        iconHost = document.createElement('div');
        iconHost.setAttribute(HOST_ATTR, 'icon');
        iconHost.__nclueAlive = true;
        iconHost.style.cssText = hostCss(
            `width:${ICON_SIZE}px;height:${ICON_SIZE}px;top:-9999px;left:-9999px;`
        );
        iconShadow = iconHost.attachShadow({ mode: 'closed' });
        loadStyles(iconShadow);

        iconEl = document.createElement('button');
        iconEl.type = 'button';
        iconEl.className = 'nc-icon nc-show';    // 图标宿主本身就是可见载体
        iconEl.title = '猜不到 · 打开密码面板';
        iconEl.appendChild(brandIcon());
        iconEl.addEventListener('mousedown', (e) => e.preventDefault());  // 不抢输入框焦点
        iconEl.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            togglePanel();
        });
        iconEl.addEventListener('mouseenter', () => clearTimeout(hideTimer));
        iconEl.addEventListener('mouseleave', scheduleHide);
        iconShadow.appendChild(iconEl);

        (document.documentElement || document.body).appendChild(iconHost);
    }

    // ── 浮层宿主 ────────────────────────────────────────────
    function ensurePanelHost() {
        if (panelHost && panelHost.isConnected) return;
        if (panelHost) panelHost.remove();

        panelHost = document.createElement('div');
        panelHost.setAttribute(HOST_ATTR, 'panel');
        panelHost.__nclueAlive = true;
        panelHost.style.cssText = hostCss(
            'width:264px;height:0;top:-9999px;left:-9999px;pointer-events:none;'
        );
        panelShadow = panelHost.attachShadow({ mode: 'closed' });
        loadStyles(panelShadow);

        panelEl = InlinePanel.build(panelShadow);
        pwEl = panelEl.querySelector('.nc-pw');
        histListEl = panelEl.querySelector('.nc-hist-list');
        histCountEl = panelEl.querySelector('.nc-hist-count');

        // 浮层自身填满宿主，保证命中区域与视觉一致
        panelEl.style.position = 'absolute';
        panelEl.style.left = '0';
        panelEl.style.top = '0';
        panelEl.style.width = '100%';

        bindPanelEvents();
        (document.documentElement || document.body).appendChild(panelHost);
    }

    function bindPanelEvents() {
        panelEl.addEventListener('mousedown', (e) => {
            if (e.target.closest('button')) e.preventDefault();
        });
        panelEl.addEventListener('mouseenter', () => clearTimeout(hideTimer));
        panelEl.addEventListener('mouseleave', scheduleHide);

        panelEl.querySelector('.nc-close').addEventListener('click', (e) => {
            e.stopPropagation();
            closePanel();
        });

        panelEl.querySelector('[data-act="use"]').addEventListener('click', (e) => {
            e.stopPropagation();
            fill(currentPassword);
        });

        panelEl.querySelector('[data-act="refresh"]').addEventListener('click', (e) => {
            e.stopPropagation();
            const svgEl = e.currentTarget.querySelector('svg');
            if (svgEl) {
                svgEl.classList.remove('spinning');
                void svgEl.offsetWidth;
                svgEl.classList.add('spinning');
                svgEl.addEventListener('animationend', () => svgEl.classList.remove('spinning'), { once: true });
            }
            generate();
        });

        panelEl.querySelector('[data-act="copy"]').addEventListener('click', async (e) => {
            e.stopPropagation();
            if (!currentPassword) return;
            const btn = e.currentTarget;
            try {
                await navigator.clipboard.writeText(currentPassword);
                saveToHistory(currentPassword);
                btn.innerHTML = InlinePanel.ICONS.check(15);
                btn.classList.add('ok');
                setTimeout(() => {
                    btn.innerHTML = InlinePanel.ICONS.copy(15);
                    btn.classList.remove('ok');
                }, 1500);
            } catch (err) { /* 剪贴板不可用时静默 */ }
        });

        pwEl.addEventListener('click', () => {
            const range = document.createRange();
            range.selectNodeContents(pwEl);
            const sel = window.getSelection();
            sel.removeAllRanges();
            sel.addRange(range);
        });
    }

    // ── 定位 ────────────────────────────────────────────────
    // 占用控件扫描要遍历输入框附近的 DOM（实测约 3ms），不能每个 scroll 事件都做。
    // 滚动时图标相对输入框的偏移不变，所以缓存「相对偏移 + 输入框尺寸」即可，
    // 只有尺寸/视口变化（例如展开折叠、窗口缩放）才重新扫描。
    let lastPlacement = null;

    function placeIcon(force) {
        if (stale()) return;
        if (!anchorField || !iconHost) return;
        if (!InlineTarget.visible(anchorField)) { hideIcon(); return; }

        const fieldRect = anchorField.getBoundingClientRect();
        const key = [
            Math.round(fieldRect.width), Math.round(fieldRect.height),
            Math.round(window.innerWidth), Math.round(window.innerHeight)
        ].join(',');

        if (!force && lastPlacement && lastPlacement.field === anchorField && lastPlacement.key === key) {
            // 复用相对偏移，跟随滚动
            iconHost.style.left = Math.round(fieldRect.right + lastPlacement.dx) + 'px';
            iconHost.style.top = Math.round(fieldRect.top + lastPlacement.dy) + 'px';
            return;
        }

        // 占用物只取「胶囊尺寸」的方块（下拉面板、菜单宿主等宽矩形会被过滤掉）
        const blocks = InlineTarget.blockingRects(anchorField);
        const candidates = InlineTarget.iconCandidates(anchorField, blocks);
        const vw = window.innerWidth;
        const vh = window.innerHeight;

        // 与占用物的重叠面积；0 表示完全空闲
        const overlapArea = (pos) => {
            const l = pos.left, r = pos.left + ICON_SIZE;
            const t = pos.top, b = pos.top + ICON_SIZE;
            let area = 0;
            for (const o of blocks) {
                const w = Math.min(r, o.right) - Math.max(l, o.left);
                const h = Math.min(b, o.bottom) - Math.max(t, o.top);
                if (w > 0 && h > 0) area += w * h;
            }
            return area;
        };

        let chosen = null;
        let bestArea = Infinity;
        for (const pos of candidates) {
            const cx = pos.left + ICON_SIZE / 2;
            const cy = pos.top + ICON_SIZE / 2;
            if (cx < 0 || cy < 0 || cx > vw || cy > vh) continue;
            const area = overlapArea(pos);
            if (area === 0) { chosen = pos; break; }
            // 全部候选都被占时，选重叠面积最小的位置，避免完全不显示
            if (area < bestArea) { bestArea = area; chosen = pos; }
        }
        if (!chosen) chosen = candidates[0];

        // 记录相对输入框的偏移，滚动时无需重算
        const dx = chosen.left - fieldRect.right;
        const dy = chosen.top - fieldRect.top;

        iconHost.style.left = Math.round(chosen.left) + 'px';
        iconHost.style.top = Math.round(chosen.top) + 'px';
        lastPlacement = { key, field: anchorField, dx, dy };
    }

    function placePanel() {
        if (!panelHost || !panelEl || !anchorField) return;
        const rect = anchorField.getBoundingClientRect();
        const gap = 6;
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const MARGIN = 8;

        // 宿主尺寸先放开，让浮层按内容自然撑开后再量
        panelHost.style.height = 'auto';
        panelEl.style.maxHeight = 'none';
        const measured = panelEl.getBoundingClientRect();
        const w = Math.round(measured.width) || 264;

        // 历史最多 30 条后浮层会变高，需限制在视口内：
        // 可用高度 = 视口高 - 上下留白 - 输入框本身高度（尽量贴近输入框）
        const maxAvailable = Math.max(180, vh - MARGIN * 2);
        const h = Math.min(Math.round(measured.height) || 180, maxAvailable);

        // 内容超过可用高度时，让浮层内部滚动而不是溢出屏幕
        if (Math.round(measured.height) > maxAvailable) {
            panelEl.style.maxHeight = maxAvailable + 'px';
            panelEl.style.overflowY = 'auto';
        } else {
            panelEl.style.overflowY = '';
        }

        let left = rect.left;
        if (left + w > vw - MARGIN) left = vw - w - MARGIN;
        if (left < MARGIN) left = MARGIN;

        // 优先显示在输入框下方；放不下时翻到上方；都放不下就贴住视口
        let top = rect.bottom + gap;
        if (top + h > vh - MARGIN) {
            const above = rect.top - gap - h;
            top = above >= MARGIN ? above : Math.max(MARGIN, vh - h - MARGIN);
        }

        panelHost.style.width = w + 'px';
        panelHost.style.height = h + 'px';
        panelHost.style.left = Math.round(left) + 'px';
        panelHost.style.top = Math.round(top) + 'px';
    }

    // ── 跨 frame 实测 ───────────────────────────────────────
    // 1Password 常把胶囊按钮渲染在父文档里、悬浮在跨域 iframe 之上。
    // iframe 内的脚本既读不到父文档，elementFromPoint 也探不到那里。
    // 做法：iframe 把自己的密码框位置 postMessage 给父框架，
    // 父框架在该位置附近实测胶囊矩形，再回传相对 iframe 的坐标。
    // 这样两个图标的间距由实测宽度决定，既紧凑又不会重叠。
    const MSG_FIELD_RECT = 'nclue:field-rect';
    const MSG_PM_RECT = 'nclue:pm-rect';

    function inIframe() {
        try { return window.top !== window.self; } catch (e) { return true; }
    }

    function askParentForPmRect() {
        if (!inIframe() || !anchorField) return;
        const r = anchorField.getBoundingClientRect();
        try {
            window.parent.postMessage({
                type: MSG_FIELD_RECT,
                rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom }
            }, '*');
        } catch (e) { /* 跨域时忽略 */ }
    }

    // 作为父框架：找出是哪个 iframe 发来的，实测后回传
    function handleFieldRectFromChild(event) {
        const data = event.data;
        if (!data || data.type !== MSG_FIELD_RECT || !data.rect) return;

        const iframes = Array.from(document.querySelectorAll('iframe'));
        const sender = iframes.find(f => {
            try { return f.contentWindow === event.source; } catch (e) { return false; }
        });
        if (!sender) return;

        const ir = sender.getBoundingClientRect();
        const rel = data.rect;

        // 把子 frame 的坐标换算到本 frame 视口，并向右多探一点
        const search = {
            left: ir.left + rel.left,
            top: ir.top + rel.top,
            right: ir.left + rel.right + 24,
            bottom: ir.top + rel.bottom
        };

        const found = InlineTarget.pmRectsNear(search);
        if (!found.length) return;

        // 合并成一个矩形，换算回子 frame 坐标
        let l = Infinity, t = Infinity, rr = -Infinity, b = -Infinity;
        for (const f of found) {
            l = Math.min(l, f.left); t = Math.min(t, f.top);
            rr = Math.max(rr, f.right); b = Math.max(b, f.bottom);
        }
        const payload = {
            type: MSG_PM_RECT,
            rect: { left: l - ir.left, top: t - ir.top, right: rr - ir.left, bottom: b - ir.top }
        };
        try { event.source.postMessage(payload, '*'); } catch (e) { /* 忽略 */ }
    }

    window.addEventListener('message', (event) => {
        const data = event.data;
        if (!data || typeof data !== 'object') return;

        if (data.type === MSG_PM_RECT && data.rect) {
            InlineTarget.setExternalRects([data.rect]);
            if (anchorField && iconHost && iconHost.style.display !== 'none' && !panelOpen) {
                placeIcon(true);
            }
            return;
        }

        if (data.type === MSG_FIELD_RECT) {
            handleFieldRectFromChild(event);
        }
    }, false);

    // ── 显示 / 隐藏 ─────────────────────────────────────────
    // 简化思路（对应实际场景）：
    // 1Password 的图标只在「密码框获得焦点」之后才出现，且出现后往往还有展开动画。
    // 实测时序：聚焦 → 约 900~1400ms 注入 → 再 400~600ms 展开到最终宽度。
    // 因此聚焦后按「先密后疏」的间隔复查几次即可，稳定就停；
    // 没有 1Password 时第一轮就是空集，直接采用默认位置，无额外开销。
    function showIcon(field) {
        ensureIconHost();
        const changed = anchorField !== field;
        anchorField = field;
        lastFocused = field;
        clearTimeout(hideTimer);
        placeIcon(changed);          // 先按当前已知情况摆好，避免闪烁
        iconHost.style.display = 'block';
        bringToFront();
        askParentForPmRect();        // 在 iframe 内时，请父框架实测 1Password 胶囊
        settlePlacement(field);
    }

    // 复查：先密后疏，总窗口约 3.9s。
    // 不用「检测到非空就认为稳定」来判断提前结束——站点自带的清除按钮也会被检测到，
    // 实测会让复查在 200ms 就收工，从而漏掉 1400ms 才出现的 1Password。
    // 直接跑完整个窗口，开销是十几次矩形读取，肉眼无感。
    const SETTLE_SCHEDULE = [80, 120, 160, 200, 250, 300, 350, 400, 450, 500, 550, 600, 700];
    function settlePlacement(field) {
        stopSettle();

        let idx = 0;
        const tick = () => {
            settleTimer = null;
            if (anchorField !== field) return;
            if (panelOpen) return;
            if (!iconHost || iconHost.style.display === 'none') return;

            placeIcon(true);
            bringToFront();   // 其它扩展可能在我们之后插入，保持自己在最上层
            askParentForPmRect();   // 让父框架实测悬浮在 iframe 之上的胶囊

            if (idx >= SETTLE_SCHEDULE.length) return;
            settleTimer = setTimeout(tick, SETTLE_SCHEDULE[idx++]);
        };

        settleTimer = setTimeout(tick, SETTLE_SCHEDULE[idx++]);
    }

    function stopSettle() {
        clearTimeout(settleTimer);
        settleTimer = null;
    }

    // 图标/浮层必须排在 DOM 末尾：其它扩展（1Password）也用极大 z-index，
    // 同层时后出现的元素在上面，主动置后可以避免被压住。
    function bringToFront() {
        if (stale()) return;
        const root = document.body || document.documentElement;
        if (!root || !iconHost) return;
        if (iconHost.parentNode !== root || root.lastElementChild !== iconHost) {
            root.appendChild(iconHost);
        }
    }

    function hideIcon() {
        stopSettle();
        closePanel();
        if (iconHost) {
            iconHost.style.display = 'none';
            iconHost.style.left = '-9999px';
            iconHost.style.top = '-9999px';
        }
    }

    function scheduleHide() {
        clearTimeout(hideTimer);
        hideTimer = setTimeout(() => {
            if (panelOpen) return;
            if (anchorField && document.activeElement === anchorField) return;
            hideIcon();
        }, 320);
    }

    function openPanel() {
        if (panelOpen) return;
        ensurePanelHost();
        panelOpen = true;
        generate();

        // 先让浮层可见再量尺寸（隐藏时量为 0）
        panelEl.classList.add('nc-show');
        panelHost.style.pointerEvents = 'auto';
        placePanel();

        // 历史是异步读取的，条目渲染完成后高度会变，需要重新量并定位
        renderHistory(() => {
            if (panelOpen) placePanel();
        });
        requestAnimationFrame(() => { if (panelOpen) placePanel(); });
        iconHost.style.display = 'none';
    }

    function closePanel() {
        if (!panelOpen) return;
        panelOpen = false;
        if (panelEl) panelEl.classList.remove('nc-show');
        if (panelHost) {
            panelHost.style.pointerEvents = 'none';
            panelHost.style.left = '-9999px';
            panelHost.style.top = '-9999px';
        }
        if (anchorField && InlineTarget.visible(anchorField) && iconHost) {
            placeIcon();
            iconHost.style.display = 'block';
        }
    }

    function togglePanel() {
        if (panelOpen) closePanel();
        else openPanel();
    }

    // ── 事件监听 ────────────────────────────────────────────
    function onFocusIn(e) {
        const el = e.target;
        if (!InlineTarget.isPasswordField(el) || !InlineTarget.visible(el)) return;
        lastFocused = el;
        if (panelOpen && anchorField === el) return;
        showIcon(el);
    }

    function onMouseOver(e) {
        const el = e.target;
        if (!InlineTarget.isPasswordField(el) || !InlineTarget.visible(el)) return;
        if (anchorField === el && iconHost && iconHost.style.display !== 'none') return;
        if (panelOpen && anchorField === el) return;
        clearTimeout(hideTimer);
        showIcon(el);
    }

    function onFocusOut(e) {
        if (!InlineTarget.isPasswordField(e.target)) return;
        scheduleHide();
    }

    // 滚动/缩放：节流到下一帧，避免每个 scroll 事件都重算占用控件
    let rafPending = false;
    function onScrollOrResize() {
        if (!anchorField) return;
        if (rafPending) return;
        rafPending = true;
        requestAnimationFrame(() => {
            rafPending = false;
            if (!anchorField) return;
            if (panelOpen) placePanel();
            else if (iconHost && iconHost.style.display !== 'none') placeIcon();
        });
    }

    function onKeyDown(e) {
        if (e.key === 'Escape' && panelOpen) closePanel();
    }

    function onDocumentClick(e) {
        if (!panelOpen) return;
        const path = e.composedPath ? e.composedPath() : [];
        if (panelHost && path.includes(panelHost)) return;
        if (iconHost && path.includes(iconHost)) return;
        closePanel();
    }

    function init() {
        if (styleReady) return;
        styleReady = true;
        ensureIconHost();
        hideIcon();

        document.addEventListener('focusin', onFocusIn, true);
        document.addEventListener('focusout', onFocusOut, true);
        document.addEventListener('mouseover', onMouseOver, true);
        document.addEventListener('keydown', onKeyDown, true);
        document.addEventListener('click', onDocumentClick, true);
        window.addEventListener('scroll', onScrollOrResize, true);
        window.addEventListener('resize', onScrollOrResize, true);

        // 收到「页面存在密码管理器」的广播后，立刻按新信息重排。
        // 1Password 的按钮可能在父框架里（跨域 iframe 内的脚本读不到），
        // 由父框架检测后经 background 广播过来。
        try {
            chrome.runtime.onMessage.addListener((msg) => {
                if (!msg || msg.type !== 'PM_HOST_PRESENT') return;
                InlineTarget.setPmFlag();
                if (anchorField && iconHost && iconHost.style.display !== 'none' && !panelOpen) {
                    placeIcon(true);
                }
            });
        } catch (e) { /* 扩展上下文失效时忽略 */ }

        // 输入框被移除时收起
        setInterval(() => {
            if (anchorField && !anchorField.isConnected) hideIcon();
        }, 1500);
    }

    init();
})();
