/**
 * SonderScene — site script. Plain JavaScript, no dependencies.
 *
 *  1. Header: solid on scroll, hides while scrolling down
 *  2. Full-screen menu
 *  3. Reveal on scroll
 *  4. Footer year
 *  5. YouTube thumbnails (fall back when a high-res frame is missing)
 *  6. Video player (opens any [data-video] link in a lightbox)
 *  7. Hero reel (muted, looping, behind the headline)
 *  8. Work filters
 *  9. Stills viewer
 * 10. Project form (sends through Web3Forms)
 */
(function () {
  'use strict';

  var doc = document.documentElement;
  doc.classList.add('js');
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* 1. Header ------------------------------------------------------------ */
  var header = document.querySelector('.site-header');
  if (header) {
    var lastY = window.scrollY;
    var onScroll = function () {
      var y = window.scrollY;
      header.classList.toggle('is-solid', y > 40);
      header.classList.toggle('is-hidden', y > 400 && y > lastY + 4);
      if (y < lastY - 4) header.classList.remove('is-hidden');
      lastY = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* 2. Menu -------------------------------------------------------------- */
  var toggle = document.querySelector('.menu-toggle');
  var menu = document.getElementById('menu');
  if (toggle && menu) {
    var setMenu = function (open) {
      document.body.classList.toggle('menu-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.querySelector('.menu-word').textContent = open ? 'Close' : 'Menu';
      menu.setAttribute('aria-hidden', String(!open));
      if (open) { var first = menu.querySelector('a'); if (first) first.focus({ preventScroll: true }); }
    };
    toggle.addEventListener('click', function () {
      setMenu(!document.body.classList.contains('menu-open'));
    });
    menu.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', function () { setMenu(false); });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && document.body.classList.contains('menu-open')) { setMenu(false); toggle.focus(); }
    });
  }

  /* 3. Reveal ------------------------------------------------------------ */
  var reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && !reduceMotion) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add('is-in'); });
  }

  /* 4. Footer year ------------------------------------------------------- */
  document.querySelectorAll('[data-year]').forEach(function (el) {
    el.textContent = new Date().getFullYear();
  });

  /* 5. Thumbnails ----------------------------------------------------------
     maxresdefault.jpg does not exist for every upload. When it is missing,
     YouTube answers with a 120px grey placeholder rather than an error, so
     check the size as well as the error event. */
  document.querySelectorAll('img[data-yt-thumb]').forEach(function (img) {
    var id = img.getAttribute('data-yt-thumb');
    var fallback = function () {
      if (img.dataset.fellBack) return;
      img.dataset.fellBack = '1';
      img.src = 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg';
    };
    img.addEventListener('error', fallback);
    var check = function () { if (img.naturalWidth && img.naturalWidth < 200) fallback(); };
    if (img.complete) check(); else img.addEventListener('load', check);
  });

  /* 6. Video player ------------------------------------------------------ */
  var player, playerBox, playerTitle, lastFocus;
  function buildPlayer() {
    player = document.createElement('div');
    player.className = 'player';
    player.setAttribute('role', 'dialog');
    player.setAttribute('aria-modal', 'true');
    player.setAttribute('aria-label', 'Video player');
    player.innerHTML =
      '<span class="player-title label"></span>' +
      '<button type="button" class="player-close">Close &times;</button>' +
      '<a class="player-out label" target="_blank" rel="noopener">Watch on YouTube &nearr;</a>' +
      '<div class="player-box"></div>';
    document.body.appendChild(player);
    playerBox = player.querySelector('.player-box');
    playerTitle = player.querySelector('.player-title');
    player.querySelector('.player-close').addEventListener('click', closePlayer);
    player.addEventListener('click', function (e) { if (e.target === player) closePlayer(); });
  }
  function openPlayer(id, title, vertical) {
    if (!player) buildPlayer();
    lastFocus = document.activeElement;
    player.classList.toggle('is-vertical', !!vertical);
    playerTitle.textContent = title || '';
    player.querySelector('.player-out').href = (vertical ? 'https://youtube.com/shorts/' : 'https://youtu.be/') + encodeURIComponent(id);
    playerBox.innerHTML = '<iframe src="https://www.youtube.com/embed/' + encodeURIComponent(id) +
      '?autoplay=1&rel=0&modestbranding=1&playsinline=1" title="' + (title || 'Video').replace(/"/g, '&quot;') +
      '" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>';
    player.classList.add('is-open');
    document.body.style.overflow = 'hidden';
    player.querySelector('.player-close').focus();
  }
  function closePlayer() {
    if (!player) return;
    player.classList.remove('is-open');
    document.body.style.overflow = '';
    setTimeout(function () { playerBox.innerHTML = ''; }, 400);
    if (lastFocus) lastFocus.focus();
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && player && player.classList.contains('is-open')) closePlayer();
  });
  document.addEventListener('click', function (e) {
    var link = e.target.closest('[data-video]');
    if (!link || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    openPlayer(link.getAttribute('data-video'), link.getAttribute('data-title'), link.hasAttribute('data-vertical'));
  });

  /* 7. Hero reel ----------------------------------------------------------
     The poster stays underneath for good. The muted reel only fades in
     once the YouTube player itself says it is playing, so a slow phone,
     a network that blocks YouTube or a missing codec leaves a good still
     frame instead of a black box. Carried over from the August fix. */
  var hero = document.querySelector('[data-reel]');
  if (hero && !reduceMotion) {
    var conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection || {};
    if (!conn.saveData && !/^(slow-)?2g$/.test(conn.effectiveType || '')) {
      var reelId = hero.getAttribute('data-reel');
      var slot = hero.querySelector('.hero-frame');
      var reelFrame = null, answered = false, handshake = null;
      var send = function (msg) {
        if (reelFrame && reelFrame.contentWindow) {
          try { reelFrame.contentWindow.postMessage(JSON.stringify(msg), '*'); } catch (err) {}
        }
      };
      var command = function (func) { send({ event: 'command', func: func, args: [] }); };
      window.addEventListener('message', function (e) {
        if (!/^https:\/\/(www\.)?youtube(-nocookie)?\.com$/.test(e.origin)) return;
        var data; try { data = JSON.parse(e.data); } catch (err) { return; }
        answered = true;
        if (handshake) { clearInterval(handshake); handshake = null; }
        // If YouTube refuses to play (blocked network, region, removed
        // video), drop the frame so the poster still shows.
        if (data && data.event === 'onError') {
          slot.classList.remove('is-playing');
          if (reelFrame && reelFrame.parentNode) reelFrame.parentNode.removeChild(reelFrame);
          return;
        }
        var info = data && data.info;
        var state = (data && data.event === 'onStateChange') ? info
                  : (info && typeof info.playerState !== 'undefined') ? info.playerState : null;
        // Only fade in on a real "playing" (1). Buffering can come before a
        // refusal, and then the visitor would see YouTube's error screen.
        if (state === 1) slot.classList.add('is-playing');
        else if (state === -1 || state === 5) slot.classList.remove('is-playing');
      });
      var start = function () {
        if (reelFrame) return;
        reelFrame = document.createElement('iframe');
        reelFrame.src = 'https://www.youtube-nocookie.com/embed/' + reelId + '?' + [
          'autoplay=1', 'mute=1', 'loop=1', 'playlist=' + reelId, 'controls=0',
          'modestbranding=1', 'rel=0', 'playsinline=1', 'iv_load_policy=3',
          'disablekb=1', 'fs=0', 'enablejsapi=1',
          'origin=' + encodeURIComponent(location.origin)
        ].join('&');
        reelFrame.title = '';
        reelFrame.setAttribute('aria-hidden', 'true');
        reelFrame.setAttribute('allow', 'autoplay; encrypted-media');
        reelFrame.setAttribute('tabindex', '-1');
        reelFrame.addEventListener('load', function () {
          var tries = 0;
          var knock = function () { send({ event: 'listening', id: 'reel' }); command('addEventListener'); };
          knock();
          handshake = setInterval(function () {
            if (answered || ++tries > 24) { clearInterval(handshake); handshake = null; return; }
            knock();
          }, 250);
        });
        slot.appendChild(reelFrame);
      };
      if (document.readyState === 'complete') start();
      else window.addEventListener('load', start, { once: true });
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (entries) {
          entries.forEach(function (e) { command(e.isIntersecting ? 'playVideo' : 'pauseVideo'); });
        }, { threshold: 0.15 }).observe(hero);
      }
    }
  }

  /* 8. Work filters ------------------------------------------------------ */
  var filterBar = document.querySelector('[data-filters]');
  if (filterBar) {
    var groups = document.querySelectorAll('[data-group]');
    var buttons = filterBar.querySelectorAll('[data-filter]');
    var apply = function (key, push) {
      var known = false;
      buttons.forEach(function (b) {
        var on = b.getAttribute('data-filter') === key;
        if (on) known = true;
        b.setAttribute('aria-pressed', String(on));
      });
      if (!known) { key = 'all'; buttons[0].setAttribute('aria-pressed', 'true'); }
      groups.forEach(function (g) {
        g.hidden = !(key === 'all' || g.getAttribute('data-group') === key);
        if (!g.hidden) g.querySelectorAll('.reveal').forEach(function (r) { r.classList.add('is-in'); });
      });
      if (push) {
        var url = new URL(window.location.href);
        if (key === 'all') url.searchParams.delete('c'); else url.searchParams.set('c', key);
        history.replaceState(null, '', url);
      }
    };
    buttons.forEach(function (b) {
      b.addEventListener('click', function () { apply(b.getAttribute('data-filter'), true); });
    });
    apply(new URLSearchParams(window.location.search).get('c') || 'all', false);
  }

  /* 9. Stills viewer ----------------------------------------------------- */
  var stills = Array.prototype.slice.call(document.querySelectorAll('.still'));
  if (stills.length) {
    var viewer, vImg, vCount, index = 0;
    var build = function () {
      viewer = document.createElement('div');
      viewer.className = 'viewer';
      viewer.setAttribute('role', 'dialog');
      viewer.setAttribute('aria-modal', 'true');
      viewer.setAttribute('aria-label', 'Photo viewer');
      viewer.innerHTML =
        '<button type="button" class="viewer-close">Close &times;</button>' +
        '<img alt="">' +
        '<div class="viewer-bar"><button type="button" data-step="-1">&larr; Prev</button>' +
        '<span class="mono viewer-count"></span>' +
        '<button type="button" data-step="1">Next &rarr;</button></div>';
      document.body.appendChild(viewer);
      vImg = viewer.querySelector('img');
      vCount = viewer.querySelector('.viewer-count');
      viewer.querySelector('.viewer-close').addEventListener('click', hide);
      viewer.querySelectorAll('[data-step]').forEach(function (b) {
        b.addEventListener('click', function () { step(+b.getAttribute('data-step')); });
      });
      viewer.addEventListener('click', function (e) { if (e.target === viewer) hide(); });
    };
    var render = function () {
      var s = stills[index];
      vImg.src = s.getAttribute('data-full');
      vImg.alt = s.querySelector('img').alt;
      vCount.textContent = String(index + 1).padStart(2, '0') + ' / ' + String(stills.length).padStart(2, '0');
    };
    var step = function (d) { index = (index + d + stills.length) % stills.length; render(); };
    var show = function (i) {
      if (!viewer) build();
      lastFocus = document.activeElement;
      index = i; render();
      viewer.classList.add('is-open');
      document.body.style.overflow = 'hidden';
      viewer.querySelector('.viewer-close').focus();
    };
    var hide = function () {
      viewer.classList.remove('is-open');
      document.body.style.overflow = '';
      if (lastFocus) lastFocus.focus();
    };
    stills.forEach(function (el, i) { el.addEventListener('click', function () { show(i); }); });
    document.addEventListener('keydown', function (e) {
      if (!viewer || !viewer.classList.contains('is-open')) return;
      if (e.key === 'Escape') hide();
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    });
  }

  /* 10. Project form ------------------------------------------------------
     Sends with Web3Forms (free; the access key is emailed to whoever signs
     up and is safe to have in the page). Until a key is pasted into the
     form's data-access-key, the form says plainly that it is not connected
     yet and points people to email and WhatsApp. It never shows "sent"
     unless Web3Forms confirms it. */
  var form = document.querySelector('[data-project-form]');
  if (form) {
    var status = form.querySelector('.form-status');
    var submit = form.querySelector('button[type="submit"]');
    var key = (form.getAttribute('data-access-key') || '').trim();
    var connected = key && key.indexOf('PASTE') === -1;
    var fallbackHtml = 'You can also email <a href="mailto:jeftenotwstudios@gmail.com">jeftenotwstudios@gmail.com</a> or <a href="https://wa.me/27761708151" target="_blank" rel="noopener">WhatsApp us</a>.';
    var say = function (state, html) { status.setAttribute('data-state', state); status.innerHTML = html; };

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!form.reportValidity()) return;
      if (!connected) {
        say('error', 'This form isn&rsquo;t switched on yet, so nothing was sent. ' + fallbackHtml);
        return;
      }
      var data = Object.fromEntries(new FormData(form));
      if (data.botcheck) return; // a bot filled the hidden field
      delete data.botcheck;
      data.access_key = key;
      data.subject = 'New project enquiry from ' + (data.name || 'the website');
      data.from_name = 'SonderScene website';
      data.replyto = data.email;

      submit.disabled = true;
      say('', 'Sending&hellip;');
      fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data)
      })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, body: j }; }); })
        .then(function (res) {
          if (res.ok && res.body && res.body.success) {
            form.reset();
            say('ok', 'Thank you. Your message is with us, and we&rsquo;ll be in touch soon.');
          } else {
            say('error', 'Sorry, that didn&rsquo;t send. ' + fallbackHtml);
          }
        })
        .catch(function () { say('error', 'Sorry, that didn&rsquo;t send. ' + fallbackHtml); })
        .then(function () { submit.disabled = false; });
    });
  }
})();
