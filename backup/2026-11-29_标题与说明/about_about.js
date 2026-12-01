// about.js — 关于面板：作者信息、联系方式、二维码、版本
// 由 popup.js 调用 About.init() / About.open() / About.close()
// 要改作者资料或二维码，只需改下面的 PROFILE 与 QRS 两处。
const About = (() => {
    const PROFILE = {
        avatar: 'about/avatar.svg',
        name: 'idesign',
        desc: '独立视觉设计师、AI 导演，平时喜欢折腾 AI 模型、AI视频生成和 AI 自动化工具。',
        tags: ['AI 工具', 'Python', 'Windows', 'Mac OS'],
        email: 'idesign2015@163.com',
        github: 'https://github.com/idesign2018',
        gitee: 'https://gitee.com/idesigns'
    };

    // 二维码：label 显示在图下方，src 为图片路径
    const QRS = [
        { label: '+V',       src: 'about/wechat.jpg' },
        { label: '小红书',    src: 'about/xhs.jpg' },
        { label: '喝杯咖啡',  src: 'about/reward.jpg' }
    ];

    const VERSION = '0.1.0';

    let built = false;

    function esc(s) {
        return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    function build() {
        if (built) return;
        const body = document.getElementById('aboutBody');
        if (!body) return;

        body.innerHTML = `
            <div class="about-who">
                <img class="about-avatar" src="${esc(PROFILE.avatar)}" alt="头像">
                <div class="about-who-text">
                    <div class="about-name">${esc(PROFILE.name)}</div>
                    <div class="about-desc">${esc(PROFILE.desc)}</div>
                    <div class="about-tags">${PROFILE.tags.map(t => `<span class="about-tag">${esc(t)}</span>`).join('')}</div>
                </div>
            </div>

            <div class="about-sep"></div>

            <div class="about-links">
                <a href="mailto:${esc(PROFILE.email)}" data-copy="${esc(PROFILE.email)}"
                   title="点击复制：${esc(PROFILE.email)}">邮箱</a><span class="bar">|</span>
                <a href="${esc(PROFILE.github)}" data-open="${esc(PROFILE.github)}" title="${esc(PROFILE.github)}">GitHub</a><span class="bar">|</span>
                <a href="${esc(PROFILE.gitee)}" data-open="${esc(PROFILE.gitee)}" title="${esc(PROFILE.gitee)}">Gitee</a>
            </div>

            <div class="about-qrs">
                ${QRS.map(q => `
                    <figure class="about-qr-card">
                        <img class="about-qr" src="${esc(q.src)}" alt="${esc(q.label)}" data-qr="${esc(q.src)}">
                        <figcaption>${esc(q.label)}</figcaption>
                    </figure>`).join('')}
            </div>
            

            <div class="about-meta">
                
                免费使用，不收集任何数据，密码仅保存在本地。
            </div>`;

        bindLinks(body);
        bindQrs(body);
        built = true;
    }

    function openTab(url) {
        if (typeof chrome !== 'undefined' && chrome.tabs) {
            chrome.tabs.create({ url });
        } else {
            window.open(url, '_blank');
        }
    }

    function bindLinks(body) {
        body.querySelectorAll('a[data-copy]').forEach(a => {
            a.addEventListener('click', (e) => {
                e.preventDefault();
                const text = a.getAttribute('data-copy');
                navigator.clipboard.writeText(text).then(() => {
                    const old = a.textContent;
                    a.textContent = '已复制';
                    a.classList.add('copied');
                    setTimeout(() => {
                        a.textContent = old;
                        a.classList.remove('copied');
                    }, 1400);
                }).catch(() => {});
            });
        });

        body.querySelectorAll('a[data-open]').forEach(a => {
            a.addEventListener('click', (e) => {
                e.preventDefault();
                openTab(a.getAttribute('data-open'));
            });
        });
    }

    function bindQrs(body) {
        const panel = document.getElementById('aboutPanel');
        const zoom = document.createElement('img');
        zoom.className = 'qr-zoom';
        panel.appendChild(zoom);
        body.querySelectorAll('img[data-qr]').forEach(img => {
            img.addEventListener('mouseenter', () => {
                zoom.src = img.getAttribute('data-qr');
                zoom.style.display = 'block';
            });
            img.addEventListener('mouseleave', () => { zoom.style.display = 'none'; });
        });
    }

    function open() {
        build();
        const panel = document.getElementById('aboutPanel');
        if (panel) panel.style.display = 'flex';
    }

    function close() {
        const panel = document.getElementById('aboutPanel');
        if (panel) panel.style.display = 'none';
    }

    function isOpen() {
        const panel = document.getElementById('aboutPanel');
        return panel && panel.style.display !== 'none';
    }

    function init() {
        const panel = document.getElementById('aboutPanel');
        if (!panel) return;
        document.getElementById('aboutBtn').addEventListener('click', open);
        document.getElementById('aboutCloseBtn').addEventListener('click', close);
        panel.addEventListener('click', (e) => {
            if (e.target === panel) close();
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && isOpen()) close();
        });
    }

    return { init, open, close, isOpen };
})();
