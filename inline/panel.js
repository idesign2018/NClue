// inline/panel.js — 极简浮层 UI（Shadow DOM 内渲染）
// 内容：当前密码 + 使用 / 刷新 / 复制 + 最近历史密码
const InlinePanel = (() => {
    const ICON_SIZE = 14;

    const svg = (size, sw, body) =>
        `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

    const ICONS = {
        refresh: (s) => svg(s, 2, '<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.36-3.36L23 10M1 14l5.13 4.36A9 9 0 0 0 20.49 15"/>'),
        copy:    (s) => svg(s, 2, '<rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'),
        check:   (s) => svg(s, 2.5, '<polyline points="20 6 9 17 4 12"/>'),
        close:   (s) => svg(s, 2.4, '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>')
    };

    function esc(s) {
        return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    function charSpans(pw) {
        return Array.from(pw).map(ch => {
            const t = NClueCore.charType(ch);
            return `<span class="nc-char ${t}">${esc(ch)}</span>`;
        }).join('');
    }

    function formatDate(ts) {
        const d = new Date(ts || Date.now());
        const pad = n => String(n).padStart(2, '0');
        return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }

    // 生成浮层 DOM（一次构建，后续只更新内容）
    function build(shadow) {
        const wrap = document.createElement('div');
        wrap.className = 'nc-panel';
        wrap.innerHTML = `
            <div class="nc-head">
                <span class="nc-title">猜不到 · NClue</span>
                <button type="button" class="nc-close" title="关闭">${ICONS.close(12)}</button>
            </div>
            <div class="nc-pw" title="点击选中整段密码"></div>
            <div class="nc-row">
                <button type="button" class="nc-btn nc-btn-primary" data-act="use">使用</button>
                <button type="button" class="nc-btn nc-btn-icon" data-act="refresh" title="重新生成">${ICONS.refresh(15)}</button>
                <button type="button" class="nc-btn nc-btn-icon" data-act="copy" title="复制密码">${ICONS.copy(15)}</button>
            </div>
            <div class="nc-hist">
                <div class="nc-hist-head"><span>历史密码</span><span class="nc-hist-count"></span></div>
                <div class="nc-hist-scroll"><div class="nc-hist-list"></div></div>
            </div>`;
        shadow.appendChild(wrap);
        return wrap;
    }

    // 渲染密码（带字符着色 + 过长缩字号）
    function renderPw(pwEl, pw) {
        pwEl.classList.toggle('dense', (pw || '').length > 30);
        pwEl.innerHTML = pw ? charSpans(pw) : '<span style="opacity:.35;font-weight:400">点击刷新生成密码</span>';
    }

    // 历史密码显示上限：列表内滚动，最多 30 条
    const HIST_MAX = 30;

    // 渲染历史：取最近 HIST_MAX 条，标题显示总数
    function renderHistory(listEl, countEl, history, onUse) {
        const total = history ? history.length : 0;
        const list = (history || []).slice(-HIST_MAX).reverse();
        if (countEl) {
            // 记录多于上限时，提示实际可见条数，避免误解为全部丢失
            countEl.textContent = total
                ? (total > HIST_MAX ? `共 ${total} 条 · 显示最近 ${HIST_MAX}` : `共 ${total} 条`)
                : '';
        }
        listEl.innerHTML = '';

        if (!list.length) {
            listEl.innerHTML = '<div class="nc-hist-empty">暂无记录</div>';
            return;
        }

        list.forEach((item) => {
            const row = document.createElement('div');
            row.className = 'nc-hist-item';
            row.title = formatDate(item.ts) + ' 生成';
            row.innerHTML = `
                <span class="nc-hist-pw">${charSpans(item.password)}</span>
                <button type="button" class="nc-hist-use">使用</button>`;

            row.addEventListener('click', (e) => {
                e.stopPropagation();
                onUse(item.password);
            });
            listEl.appendChild(row);
        });

        bindScrollHint(listEl);
    }

    // 滚动条被全局隐藏，用底部渐隐提示「还有更多」
    function bindScrollHint(listEl) {
        const scrollWrap = listEl.closest('.nc-hist-scroll');
        if (!scrollWrap) return;

        const update = () => {
            const more = listEl.scrollHeight > listEl.clientHeight + 2 &&
                listEl.scrollTop + listEl.clientHeight < listEl.scrollHeight - 2;
            scrollWrap.classList.toggle('more', more);
        };

        if (!listEl.__ncHintBound) {
            listEl.addEventListener('scroll', update, { passive: true });
            listEl.__ncHintBound = true;
        }
        // 布局完成后再判定，避免拿到渲染前的尺寸
        requestAnimationFrame(update);
    }

    return { build, renderPw, renderHistory, ICONS };
})();

if (typeof window !== 'undefined') window.InlinePanel = InlinePanel;
