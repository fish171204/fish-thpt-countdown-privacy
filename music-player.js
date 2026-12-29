/*
 * Trình phát nhạc nền dùng chung cho các trang (index.html, download-app/index.html).
 * Nhạc phát qua YouTube IFrame API; bấm vào thẻ nhạc để mở danh sách và chọn bài.
 * Thêm bài mới chỉ cần thêm một dòng vào TRACKS.
 */
(function () {
  'use strict';

  var TRACKS = [
    { id: 'UmcZNkYjY4s', title: 'Chẳng còn những ngày ấy', artist: 'Vinz', start: 16, end: 311 }, // 0:16 – 5:11
    { id: '6Lrb6Yf21m8', title: 'A Little Dream of Me', artist: 'Công Dương ft. Thảo Tâm', start: 3 },
    { id: 'J3IRYx3PzzM', title: 'Cảm Ơn Người Đã Thức Cùng Tôi', artist: 'Phùng Khánh Linh', start: 5 },
    { id: 'tRjhhCEdd6s', title: 'Mình Cùng Nhau Đóng Băng', artist: 'Thùy Chi', start: 0 },
    { id: '9EwqXZtviTM', title: 'Nụ Cười 18 20', artist: 'Doãn Hiếu', start: 17 },
  ];

  var ytPlayer = null;
  var current = 0;
  var musicMuted = true;
  var errorStreak = 0;
  // Bài hiện tại đã thật sự phát chưa. YouTube có thể báo ENDED hai lần khi bài
  // có mốc kết thúc; lần thừa đến trước khi bài mới kịp phát nên phải bỏ qua.
  var started = false;
  // true = trình duyệt chưa cho phát tiếng: bài đang nằm chờ, chưa chạy.
  var waiting = false;

  var els = {};

  // Biểu tượng loa dạng SVG (nét trắng): đang bật tiếng / đang tắt tiếng / tạm dừng.
  var SVG_HEAD = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  var SPEAKER = '<path d="M11 5 6 9H2v6h4l5 4V5z" fill="currentColor"/>';
  var ICONS = {
    on: SVG_HEAD + SPEAKER + '<path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>',
    off: SVG_HEAD + SPEAKER + '<line x1="16" y1="9" x2="22" y2="15"/><line x1="22" y1="9" x2="16" y2="15"/></svg>',
    play: SVG_HEAD + '<path d="M8 5v14l11-7z" fill="currentColor"/></svg>',
  };

  function el(tag, props, children) {
    var node = document.createElement(tag);
    Object.keys(props || {}).forEach(function (k) {
      if (k === 'style') node.style.cssText = props[k];
      else if (k === 'text') node.textContent = props[k];
      else node.setAttribute(k, props[k]);
    });
    (children || []).forEach(function (c) { node.appendChild(c); });
    return node;
  }

  function injectStyle() {
    var css = [
      '#music-disc.spinning{animation:music-disc-spin 4s linear infinite}',
      '@keyframes music-disc-spin{from{transform:rotate(0)}to{transform:rotate(360deg)}}',
      '#music-pick{display:flex;align-items:center;gap:12px;min-width:0;flex:1;background:none;border:none;padding:0;margin:0;color:inherit;font:inherit;text-align:left;cursor:pointer}',
      '#music-pick:focus-visible,#music-toggle-btn:focus-visible{outline:2px solid var(--accent,#9b8cff);outline-offset:3px;border-radius:12px}',
      '#music-chevron{flex-shrink:0;font-size:15px;line-height:1;color:var(--muted);transition:transform .2s}',
      '#music-player-card.open #music-chevron{transform:rotate(180deg)}',
      '#music-hint{position:fixed;right:20px;bottom:84px;z-index:9997;padding:8px 12px;border-radius:12px;background:var(--accent2);color:#fff;font-size:12px;font-weight:600;pointer-events:none;opacity:0;transform:translateY(6px);transition:opacity .25s,transform .25s}',
      '#music-hint.show{opacity:1;transform:none}',
      '#music-list{position:fixed;right:20px;bottom:84px;z-index:9998;width:280px;max-width:calc(100vw - 40px);max-height:min(60vh,340px);overflow:auto;padding:6px;border-radius:16px;background:var(--glass);border:1px solid var(--border);box-shadow:0 8px 24px rgba(0,0,0,.35);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);opacity:0;transform:translateY(8px) scale(.98);pointer-events:none;transition:opacity .18s,transform .18s}',
      '#music-list.open{opacity:1;transform:none;pointer-events:auto}',
      '#music-list button{display:flex;align-items:center;gap:10px;width:100%;padding:9px 10px;border:none;border-radius:12px;background:transparent;color:var(--text);font:inherit;text-align:left;cursor:pointer}',
      '#music-list button:hover,#music-list button:focus-visible{background:rgba(255,255,255,.08);outline:none}',
      '#music-list button.active{background:rgba(255,255,255,.12)}',
      '.music-num{flex-shrink:0;width:22px;text-align:center;font-size:12px;color:var(--muted)}',
      '.music-info{min-width:0;flex:1}',
      '.music-info b{display:block;font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.music-info span{display:block;font-size:11px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    ].join('');
    document.head.appendChild(el('style', { text: css }));
  }

  function buildUi() {
    var holder = el('div', {
      id: 'yt-audio-player',
      style: 'position:fixed;bottom:0;right:0;width:2px;height:2px;opacity:0;pointer-events:none;',
    });

    els.disc = el('div', {
      id: 'music-disc',
      style: 'width:38px;height:38px;border-radius:50%;background:linear-gradient(135deg,var(--accent2),var(--accent));display:flex;align-items:center;justify-content:center;flex-shrink:0;font-size:16px;',
      text: '🎵',
    });
    els.title = el('div', {
      style: 'font-size:13px;font-weight:600;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;',
    });
    els.artist = el('div', {
      style: 'font-size:11px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;',
    });
    var info = el('div', { style: 'min-width:0;flex:1;' }, [els.title, els.artist]);
    var chevron = el('span', { id: 'music-chevron', 'aria-hidden': 'true', text: '▴' });

    els.pick = el('button', {
      id: 'music-pick',
      type: 'button',
      'aria-haspopup': 'true',
      'aria-expanded': 'false',
      'aria-controls': 'music-list',
      'aria-label': 'Chọn bài nhạc',
    }, [els.disc, info, chevron]);

    els.toggle = el('button', {
      id: 'music-toggle-btn',
      type: 'button',
      'aria-label': 'Bật tiếng nhạc nền',
      title: 'Bật tiếng',
      style: 'flex-shrink:0;width:34px;height:34px;border-radius:50%;border:none;background:var(--accent2);color:#fff;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0;',
    });
    els.toggle.innerHTML = ICONS.off;

    els.card = el('div', {
      id: 'music-player-card',
      style: 'position:fixed;bottom:20px;right:20px;z-index:9999;display:flex;align-items:center;gap:12px;background:var(--glass);border:1px solid var(--border);border-radius:16px;padding:8px 14px 8px 8px;box-shadow:0 8px 24px rgba(0,0,0,0.35);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);max-width:290px;',
    }, [els.pick, els.toggle]);

    els.hint = el('div', { id: 'music-hint', text: '🔊 Chạm bất kỳ đâu để phát nhạc', 'aria-live': 'polite' });
    els.list = el('div', { id: 'music-list', role: 'menu', 'aria-label': 'Danh sách nhạc' });
    TRACKS.forEach(function (t, i) {
      var btn = el('button', { type: 'button', role: 'menuitem', 'data-i': String(i) }, [
        el('span', { class: 'music-num', text: String(i + 1) }),
        el('span', { class: 'music-info' }, [
          el('b', { text: t.title }),
          el('span', { text: t.artist }),
        ]),
      ]);
      btn.addEventListener('click', function () { selectTrack(i); });
      els.list.appendChild(btn);
    });

    document.body.appendChild(holder);
    document.body.appendChild(els.list);
    document.body.appendChild(els.hint);
    document.body.appendChild(els.card);

    els.pick.addEventListener('click', function (e) {
      e.stopPropagation();
      setListOpen(!els.list.classList.contains('open'));
    });
    els.toggle.addEventListener('click', toggleMusic);
    els.list.addEventListener('click', function (e) { e.stopPropagation(); });
    document.addEventListener('click', function () { setListOpen(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') setListOpen(false);
    });

    renderCurrent();
  }

  function setListOpen(open) {
    if (open) els.hint.classList.remove('show');
    els.list.classList.toggle('open', open);
    els.card.classList.toggle('open', open);
    els.pick.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function renderCurrent() {
    var t = TRACKS[current];
    els.title.textContent = t.title;
    els.artist.textContent = t.artist;
    Array.prototype.forEach.call(els.list.children, function (b, i) {
      b.classList.toggle('active', i === current);
      b.firstChild.textContent = i === current ? '♪' : String(i + 1);
    });
  }

  function setMusicButtonIcon(muted, showPlayIcon) {
    var state = showPlayIcon ? 'play' : (muted ? 'off' : 'on');
    if (state === 'on') els.hint.classList.remove('show');
    var label = { play: 'Phát', off: 'Bật tiếng', on: 'Tắt tiếng' }[state];
    els.toggle.innerHTML = ICONS[state];
    els.toggle.setAttribute('aria-label', label + ' nhạc nền');
    els.toggle.title = label;
  }

  function playTrack(index) {
    current = (index + TRACKS.length) % TRACKS.length;
    started = false;
    renderCurrent();
    if (!ytPlayer || !ytPlayer.loadVideoById) return;
    var t = TRACKS[current];
    var request = { videoId: t.id, startSeconds: t.start };
    if (t.end) request.endSeconds = t.end; // hết đoạn này thì tính là hết bài
    ytPlayer.loadVideoById(request);
    ytPlayer.playVideo();
  }

  // Người dùng chủ động chọn bài thì bật tiếng luôn (đã có tương tác nên trình duyệt cho phép).
  function selectTrack(index) {
    setListOpen(false);
    waiting = false;
    playTrack(index);
    if (ytPlayer && ytPlayer.unMute) {
      ytPlayer.unMute();
      ytPlayer.setVolume(100);
      musicMuted = false;
      setMusicButtonIcon(false, false);
    }
  }

  function toggleMusic() {
    if (!ytPlayer || !ytPlayer.getPlayerState) return;
    var playing = ytPlayer.getPlayerState() === YT.PlayerState.PLAYING;

    if (!playing) {
      // Luôn ưu tiên phát lại trước, bất kể trạng thái mute trước đó.
      startPlayback();
      setMusicButtonIcon(false, false);
      return;
    }
    if (musicMuted) {
      ytPlayer.unMute();
      ytPlayer.setVolume(100);
    } else {
      ytPlayer.mute();
    }
    musicMuted = !musicMuted;
    setMusicButtonIcon(musicMuted, false);
  }

  // Mở trang thì phát có tiếng luôn nếu trình duyệt cho phép. Nếu bị chặn thì
  // KHÔNG chạy nhạc câm: bài nằm chờ ở đầu đoạn, chạm vào trang mới bắt đầu.
  function startPlayback() {
    if (!ytPlayer || !ytPlayer.playVideo) return;
    waiting = false;
    musicMuted = false;
    els.hint.classList.remove('show');
    ytPlayer.unMute();
    ytPlayer.setVolume(100);
    ytPlayer.playVideo();
  }

  function waitForGesture() {
    if (waiting || !ytPlayer) return;
    var t = TRACKS[current];
    var request = { videoId: t.id, startSeconds: t.start };
    if (t.end) request.endSeconds = t.end;
    waiting = true;
    started = false;
    ytPlayer.cueVideoById(request); // nạp sẵn nhưng chưa phát
    setMusicButtonIcon(true, true);
    els.hint.classList.add('show');
  }

  // Sau 2,5 giây vẫn chưa phát được thì coi như bị chặn.
  function checkStarted() {
    setTimeout(function () {
      if (waiting || started) return;
      var state = ytPlayer.getPlayerState();
      if (state !== YT.PlayerState.PLAYING && state !== YT.PlayerState.BUFFERING) waitForGesture();
    }, 2500);
  }

  window.onYouTubeIframeAPIReady = function () {
    var vars = { autoplay: 1, controls: 0, playsinline: 1, start: TRACKS[current].start };
    if (TRACKS[current].end) vars.end = TRACKS[current].end;
    ytPlayer = new YT.Player('yt-audio-player', {
      videoId: TRACKS[current].id,
      playerVars: vars,
      events: {
        onReady: function () {
          startPlayback();
          checkStarted();
        },
        onAutoplayBlocked: waitForGesture,
        // Video không cho nhúng / bị xoá / lỗi mạng: bỏ qua, chuyển sang bài kế
        // thay vì để thẻ nhạc im lặng mà vẫn hiện biểu tượng đang phát.
        onError: function () {
          errorStreak += 1;
          if (errorStreak < TRACKS.length) playTrack(current + 1);
          else setMusicButtonIcon(true, true);
        },
        onStateChange: function (e) {
          els.disc.classList.toggle('spinning', e.data === YT.PlayerState.PLAYING);
          if (e.data === YT.PlayerState.PLAYING) {
            errorStreak = 0;
            started = true;
          }
          if (e.data === YT.PlayerState.CUED) {
            if (!waiting) ytPlayer.playVideo(); // trình duyệt chưa tự phát bài vừa nạp
          } else if (e.data === YT.PlayerState.ENDED) {
            // hết bài thì sang bài kế, hết danh sách thì quay lại đầu
            if (started) playTrack(current + 1);
            else ytPlayer.playVideo();
          } else if (e.data === YT.PlayerState.PAUSED) {
            // Bị tạm dừng ngoài ý muốn (khoá máy, đổi tab...): hiện nút "phát lại".
            setMusicButtonIcon(true, true);
          } else if (e.data === YT.PlayerState.PLAYING) {
            setMusicButtonIcon(musicMuted, false);
          }
        },
      },
    });
  };

  // Chạm/bấm phím bất kỳ đâu khi nhạc đang chờ thì phát. Không gỡ listener sớm:
  // người xem có thể chạm trước cả khi trình phát kịp sẵn sàng.
  function onUserGesture(e) {
    if (!waiting) return;
    // Thẻ và danh sách nhạc tự xử lý thao tác của chúng.
    if (e && e.target && e.target.closest && e.target.closest('#music-player-card, #music-list')) return;
    startPlayback();
    setTimeout(function () {
      if (!started) { waiting = false; waitForGesture(); } // vẫn bị chặn: chờ lần chạm sau
    }, 4000);
  }

  function init() {
    injectStyle();
    buildUi();
    // touchend/click/keydown là các thao tác trình duyệt tính là "người dùng cho phép".
    document.addEventListener('click', onUserGesture);
    document.addEventListener('touchend', onUserGesture);
    document.addEventListener('keydown', onUserGesture);
    var s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    document.head.appendChild(s);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
