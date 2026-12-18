/* Real media controls with separate live-preview and replay experiences. */
(function () {
    const sessions = new Map();
    let current;
    const el = id => document.getElementById(id);
    const video = () => el('watch-video');
    function setTab(tab) {
        for (const key of ['main', 'about']) {
            el('watch-tab-' + key).setAttribute('aria-selected', String(key === tab));
            el('watch-panel-' + key).hidden = key !== tab;
        }
    }
    function syncPlayback() {
        const media = video();
        el('watch-start').hidden = current?.mode === 'replay' || !media.paused;
        el('watch-live-play').setAttribute('aria-label', media.paused ? '播放' : '暂停');
        el('watch-live-play').innerHTML = `<i class="fa-solid fa-${media.paused ? 'play' : 'pause'}" aria-hidden="true"></i>`;
    }
    function appendComment(name, text, own = false) {
        const row = document.createElement('div');
        row.className = 'watch-comment' + (own ? ' is-own' : '');
        const avatar = document.createElement('span');
        avatar.className = 'watch-comment-avatar';
        avatar.textContent = name.slice(0, 1);
        const copy = document.createElement('div');
        const author = document.createElement('strong');
        author.textContent = name;
        const message = document.createElement('p');
        message.textContent = text;
        copy.append(author, message);
        row.append(avatar, copy);
        el('watch-comments').append(row);
    }
    function syncLike() {
        el('watch-like').setAttribute('aria-pressed', String(current.liked));
        el('watch-like').querySelector('i').className = `fa-${current.liked ? 'solid' : 'regular'} fa-heart`;
        el('watch-like-count').textContent = 128 + Number(current.liked);
    }
    async function togglePlayback(forcePlay = false) {
        const media = video();
        if (!forcePlay && !media.paused) { media.pause(); return; }
        if (media.ended) media.currentTime = 0;
        try { await media.play(); }
        catch (error) {
            if (error.name === 'AbortError') return;
            syncPlayback();
            if (current) showToast('请点击视频播放；无法加载时请检查网络');
        }
    }
    function resolveRelated(item) {
        if (!item) return null;
        const topic = String(item.topicKey || '').toLowerCase();
        const title = String(item.title || '');
        if (topic === 'medical' || /医疗|健康|体检/.test(title)) {
            if (typeof PHASE !== 'undefined' && PHASE >= 2) {
                return {
                    tag: '本期关联服务',
                    title: '香港医疗 · 专属体检预约（¥6,800）',
                    open: () => typeof openMallProductDetail === 'function' && openMallProductDetail('health-hk')
                };
            }
            return {
                tag: '本期关联活动',
                title: '日本医疗考察与精密体检（¥38,000）',
                open: () => typeof openActivityDetailModal === 'function' && openActivityDetailModal('act2')
            };
        }
        if (topic === 'family' || topic === 'insurance' || topic === 'property' || /家办|传承|保险|家族/.test(title)) {
            return {
                tag: '本期关联活动',
                title: '新加坡单一家办实地研讨（¥45,000）',
                open: () => typeof openActivityDetailModal === 'function' && openActivityDetailModal('act5')
            };
        }
        return {
            tag: '本期关联活动',
            title: '陶笛智库 · 企业家领航班（¥12,800）',
            open: () => typeof openActivityDetailModal === 'function' && openActivityDetailModal('act4')
        };
    }
    function refreshRelated() {
        const button = el('watch-related');
        if (!button) return;
        const related = resolveRelated(current);
        if (!related) {
            button.hidden = true;
            button.onclick = null;
            return;
        }
        const label = button.querySelector('small');
        if (label) label.textContent = related.tag;
        const titleEl = el('watch-related-title');
        if (titleEl) titleEl.textContent = related.title;
        button.onclick = related.open;
        button.hidden = false;
    }
    function open(item) {
        video().pause();
        const key = item.mode === 'live' ? 'live:' + item.title : item.id;
        if (!sessions.has(key)) sessions.set(key, { liked: false, comments: [], position: 0 });
        current = Object.assign(sessions.get(key), item);
        const isLive = item.mode === 'live';
        const teacher = /牧笛/.test(item.speaker) ? 'wang-mudi' : 'tao-jin';
        const teacherName = teacher === 'wang-mudi' ? '王牧笛' : '陶矜';
        el('live-modal-title').textContent = item.title;
        el('live-modal-speaker').textContent = `主讲：${item.speaker}`;
        el('watch-kind').textContent = isLive ? '正在直播' : '直播回放';
        el('watch-meta').textContent = isLive ? '实时互动' : `${item.publishText || ''} · 原课程 ${item.duration || '--:--'}`;
        el('watch-status').textContent = isLive ? 'LIVE · 直播中' : '直播回放';
        el('watch-demo-note').textContent = '';
        el('watch-demo-note').hidden = true;
        const description = item.overview || item.desc || '';
        el('watch-description').textContent = description;
        el('watch-description').hidden = !description;
        el('watch-description-title').hidden = !description;
        el('live-modal').classList.toggle('is-replay', !isLive);
        el('watch-tabs').hidden = !isLive;
        el('watch-panel-about').setAttribute('role', isLive ? 'tabpanel' : 'region');
        if (isLive) el('watch-panel-about').setAttribute('aria-labelledby', 'watch-tab-about');
        else el('watch-panel-about').removeAttribute('aria-labelledby');
        el('watch-comments').hidden = !isLive;
        el('watch-comment-form').hidden = !isLive;
        el('watch-live-controls').hidden = !isLive;
        el('watch-media-error').hidden = true;
        el('watch-comment-input').value = current.draft || '';
        el('watch-comments').replaceChildren();
        appendComment('主持人', '欢迎进入陶笛汇直播间。欢迎在讨论区留下你的问题。');
        current.comments.forEach(text => appendComment('我', text, true));
        syncLike();
        refreshRelated();
        setTab(isLive ? 'main' : 'about');
        const media = video();
        media.controls = !isLive;
        media.loop = isLive;
        media.muted = isLive;
        media.poster = `${location.pathname.replace(/[^/]*$/, '')}assets/teachers/${teacher}.${teacher === 'wang-mudi' ? 'jpeg' : 'webp'}`;
        media.src = `./assets/teachers/${teacher}-reference.mp4`;
        media.load();
        media.playbackRate = 1;
        el('live-modal').dataset.navigationTitle = isLive ? '直播间' : '直播回放';
        el('watch-mute').setAttribute('aria-label', '开启声音');
        el('watch-mute').innerHTML = '<i class="fa-solid fa-volume-xmark" aria-hidden="true"></i>';
        openAppPage('live-modal');
        el('app-page-title-live-modal').textContent = isLive ? '直播间' : '直播回放';
        syncPlayback();
        if (isLive) togglePlayback(true);
    }
    function leave() {
        if (current) {
            current.position = video().currentTime;
            current.draft = el('watch-comment-input').value;
        }
        video().pause();
        if (document.fullscreenElement === video()) document.exitFullscreen().catch(() => {});
    }
    window.WatchExperience = {
        open, setTab, togglePlayback, refreshRelated,
        reset() { leave(); sessions.clear(); current = null; const comments = el('watch-comments'); if (comments) comments.replaceChildren(); const input = el('watch-comment-input'); if (input) input.value = ''; const like = el('watch-like'); if (like) { like.setAttribute('aria-pressed', 'false'); like.querySelector('i').className = 'fa-regular fa-heart'; el('watch-like-count').textContent = '128'; } },
        toggleLike() { if (current) { current.liked = !current.liked; syncLike(); } },
        toggleMute() {
            video().muted = !video().muted;
            el('watch-mute').setAttribute('aria-label', video().muted ? '开启声音' : '静音');
            el('watch-mute').innerHTML = `<i class="fa-solid fa-volume-${video().muted ? 'xmark' : 'high'}" aria-hidden="true"></i>`;
        },
        async fullscreen() {
            try {
                if (video().webkitEnterFullscreen) video().webkitEnterFullscreen();
                else if (video().requestFullscreen) await video().requestFullscreen();
                else showToast('当前浏览器不支持全屏，请横屏观看');
            } catch { showToast('当前浏览器无法进入全屏，请横屏观看'); }
        },
        sendComment() {
            if (current?.mode !== 'live') return;
            const text = el('watch-comment-input').value.trim();
            if (!text) return;
            if (current.comments.length >= 50) { showToast('单场讨论最多发送 50 条留言'); return; }
            current.comments.push(text);
            appendComment('我', text, true);
            current.draft = '';
            el('watch-comment-input').value = '';
            setTab('main');
            el('watch-comments').lastElementChild.scrollIntoView({ block: 'nearest' });
        }
    };
    document.addEventListener('DOMContentLoaded', () => {
        video().addEventListener('loadedmetadata', () => {
            if (current?.mode === 'replay') video().currentTime = Math.min(current.position, Math.max(0, video().duration - 0.1));
        });
        ['play', 'pause', 'ended'].forEach(event => video().addEventListener(event, syncPlayback));
        video().addEventListener('ratechange', () => {
            if (video().playbackRate !== 1) video().playbackRate = 1;
        });
        video().addEventListener('error', () => { el('watch-media-error').hidden = false; });
        el('live-modal').addEventListener('app-page-leave', leave);
        el('live-modal').addEventListener('app-page-enter', () => {
            if (current) el('app-page-title-live-modal').textContent = current.mode === 'live' ? '直播间' : '直播回放';
            refreshRelated();
        });
        document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });
        window.addEventListener('pagehide', leave);
    });
})();
