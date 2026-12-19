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
 *  9. Project form (sends through Web3Forms)
 * 10. Timeline: scroll timecode, playhead, word band, manifesto
 * 11. Play cursor over films
 * 12. Film previews: black and white to colour, muted clip on hover
 * 13. Languages: the switch menu, and offering the visitor's own language
 */
(function () {
  'use strict';

  var doc = document.documentElement;
  doc.classList.add('js');
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Translated pages carry their words for this script in window.SS_T
  // (made by i18n/build.py). English pages have none, so t() returns the English.
  var T = window.SS_T || {};
  var t = function (s) { return T[s] || s; };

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
      toggle.querySelector('.menu-word').textContent = open ? t('Close') : t('Menu');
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
    player.setAttribute('aria-label', t('Video player'));
    player.innerHTML =
      '<span class="player-title label"></span>' +
      '<button type="button" class="player-close">' + t('Close') + ' &times;</button>' +
      '<a class="player-out label" target="_blank" rel="noopener">' + t('Watch on YouTube') + ' &nearr;</a>' +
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
      '?autoplay=1&rel=0&modestbranding=1&playsinline=1" title="' + (title || t('Video')).replace(/"/g, '&quot;') +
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

  /* 9. Project form ------------------------------------------------------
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
    var fallbackHtml = t('You can also email <a href="mailto:jeftenotwstudios@gmail.com">jeftenotwstudios@gmail.com</a> or <a href="https://wa.me/27761708151" target="_blank" rel="noopener">WhatsApp us</a>.');
    var say = function (state, html) { status.setAttribute('data-state', state); status.innerHTML = html; };

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!form.reportValidity()) return;
      if (!connected) {
        say('error', t('This form isn’t switched on yet, so nothing was sent.') + ' ' + fallbackHtml);
        return;
      }
      var data = Object.fromEntries(new FormData(form));
      if (data.botcheck) return; // a bot filled the hidden field
      delete data.botcheck;
      data.access_key = key;
      data.subject = 'New project enquiry from ' + (data.name || 'the website');
      data.from_name = 'SonderScene website';
      data.language = doc.lang || 'en'; // which version of the site they wrote from
      data.replyto = data.email;

      submit.disabled = true;
      say('', t('Sending…'));
      fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data)
      })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, body: j }; }); })
        .then(function (res) {
          if (res.ok && res.body && res.body.success) {
            form.reset();
            say('ok', t('Thank you. Your message is with us, and we’ll be in touch soon.'));
          } else {
            say('error', t('Sorry, that didn’t send.') + ' ' + fallbackHtml);
          }
        })
        .catch(function () { say('error', t('Sorry, that didn’t send.') + ' ' + fallbackHtml); })
        .then(function () { submit.disabled = false; });
    });
  }
  /* 10. Timeline ----------------------------------------------------------
     The page reads like an edit: the header timecode follows the scroll at
     24 frames a second (one frame per 3px), the playhead shows how far
     through the page you are, the word band slides with the scroll and the
     manifesto lights up word by word. One rAF-throttled scroll handler. */
  var tcEl = document.querySelector('[data-tc]');
  var headEl = document.querySelector('[data-playhead]');
  var band = document.querySelector('[data-band]');
  var mani = document.querySelector('[data-manifesto]');
  var words = [];
  if (mani) {
    var target = mani.querySelector('[data-words]');
    var wrapWords = function (node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (child) {
        if (child.nodeType === 3) {
          var frag = document.createDocumentFragment();
          // Chinese and Japanese have no spaces, so they light up a character at a time.
          var parts = /^(zh|ja)/.test(doc.lang) ? (child.textContent.match(/\s+|\S/g) || [])
                                                 : child.textContent.split(/(\s+)/);
          parts.forEach(function (part) {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
            var span = document.createElement('span');
            span.className = 'w';
            span.textContent = part;
            frag.appendChild(span);
            words.push(span);
          });
          node.replaceChild(frag, child);
        } else if (child.nodeType === 1) {
          wrapWords(child);
        }
      });
    };
    if (target) wrapWords(target);
  }
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  var ticking = false;
  var paint = function () {
    ticking = false;
    var y = window.scrollY;
    var vh = window.innerHeight;
    var max = Math.max(1, document.documentElement.scrollHeight - vh);
    if (tcEl) {
      var f = Math.round(y / 3);
      tcEl.textContent = pad(Math.floor(f / 86400)) + ':' + pad(Math.floor(f / 1440) % 60) + ':' +
        pad(Math.floor(f / 24) % 60) + ':' + pad(f % 24);
    }
    if (headEl) headEl.style.transform = 'scaleX(' + Math.min(1, y / max).toFixed(4) + ')';
    if (band && !reduceMotion) {
      var r = band.getBoundingClientRect();
      var shift = (vh - r.top) * 0.35;
      band.style.transform = 'translate3d(' + (-shift).toFixed(1) + 'px,0,0)';
    }
    if (words.length) {
      var lit = words.length;
      if (!reduceMotion) {
        var m = mani.getBoundingClientRect();
        var prog = (vh * 0.85 - m.top) / (m.height * 0.75);
        lit = Math.round(Math.max(0, Math.min(1, prog)) * words.length);
      }
      for (var i = 0; i < words.length; i++) words[i].classList.toggle('is-lit', i < lit);
    }
  };
  var onTimeline = function () {
    if (!ticking) { ticking = true; window.requestAnimationFrame(paint); }
  };
  window.addEventListener('scroll', onTimeline, { passive: true });
  window.addEventListener('resize', onTimeline);
  paint();

  /* 11. Play cursor -------------------------------------------------------
     On a mouse, an orange "Play" disc follows the pointer over any film.
     Touch screens keep the plain Play label. */
  if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    var films = document.querySelectorAll('.work-link');
    if (films.length) {
      doc.classList.add('has-cursor');
      var cur = document.createElement('div');
      cur.className = 'cursor';
      cur.setAttribute('aria-hidden', 'true');
      cur.innerHTML = '<span class="cursor-in"></span>';
      cur.firstChild.textContent = t('Play');
      document.body.appendChild(cur);
      var tx = -200, ty = -200, cx = -200, cy = -200, running = false;
      var follow = function () {
        cx += (tx - cx) * (reduceMotion ? 1 : 0.22);
        cy += (ty - cy) * (reduceMotion ? 1 : 0.22);
        cur.style.transform = 'translate3d(' + cx.toFixed(1) + 'px,' + cy.toFixed(1) + 'px,0)';
        if (Math.abs(tx - cx) > 0.3 || Math.abs(ty - cy) > 0.3) window.requestAnimationFrame(follow);
        else running = false;
      };
      document.addEventListener('mousemove', function (e) {
        tx = e.clientX; ty = e.clientY;
        if (!running) { running = true; window.requestAnimationFrame(follow); }
      }, { passive: true });
      films.forEach(function (f) {
        f.addEventListener('mouseenter', function (e) {
          if (!cur.classList.contains('is-on')) { cx = tx = e.clientX; cy = ty = e.clientY; }
          cur.classList.add('is-on');
        });
        f.addEventListener('mouseleave', function () { cur.classList.remove('is-on'); });
      });
    }
  }
  /* 12. Film previews -----------------------------------------------------
     Films sit in black and white and turn to colour on hover. With a mouse,
     resting on a film for a moment also plays a short muted preview: a
     self-hosted clip when the card has one (data-clip), otherwise the
     YouTube video itself, muted, from a few seconds in, looping on a short
     stretch. It only fades in once it is really playing and is removed as
     soon as the pointer leaves, so only one preview ever loads at a time.
     Touch screens have no hover: films turn to colour as they reach the
     middle of the screen, and no video loads until the visitor taps. */
  var allFilms = Array.prototype.slice.call(document.querySelectorAll('.work-link'));
  var fineHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var netInfo = navigator.connection || navigator.mozConnection || navigator.webkitConnection || {};
  var lightData = netInfo.saveData || /^(slow-)?2g$/.test(netInfo.effectiveType || '');

  if (!fineHover && 'IntersectionObserver' in window && allFilms.length) {
    var colourIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { e.target.classList.toggle('is-colour', e.isIntersecting); });
    }, { rootMargin: '-38% 0px -38% 0px' });
    allFilms.forEach(function (f) { colourIO.observe(f); });
  }

  if (fineHover && !reduceMotion && !lightData && allFilms.length) {
    var PREVIEW_DELAY = 280;   // ms of hovering before anything loads
    var PREVIEW_LENGTH = 7;    // seconds of film before it loops back
    var live = null;           // { link, slot, el, timer, loop }

    var ytSend = function (frame, func, args) {
      if (!frame || !frame.contentWindow) return;
      try { frame.contentWindow.postMessage(JSON.stringify({ event: 'command', func: func, args: args || [] }), '*'); } catch (err) {}
    };

    var stopPreview = function () {
      if (!live) return;
      var p = live; live = null;
      clearTimeout(p.timer); clearInterval(p.loop); clearInterval(p.knock);
      p.slot.classList.remove('is-playing');
      setTimeout(function () {
        if (p.el && p.el.parentNode && (!live || live.el !== p.el)) p.el.parentNode.removeChild(p.el);
      }, 650);
    };

    var startPreview = function (link) {
      var slot = link.querySelector('.work-preview');
      if (!slot) return;
      var id = link.getAttribute('data-video');
      var clip = link.getAttribute('data-clip');
      var vertical = link.hasAttribute('data-vertical');
      var from = vertical ? 1 : 8;
      var p = { link: link, slot: slot, el: null, timer: null, loop: null, knock: null, answered: false };
      live = p;
      p.timer = setTimeout(function () {
        if (live !== p) return;
        if (clip) {
          var v = document.createElement('video');
          v.muted = true; v.loop = true; v.playsInline = true; v.autoplay = true;
          v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
          v.preload = 'auto'; v.src = clip;
          v.addEventListener('playing', function () { if (live === p) slot.classList.add('is-playing'); });
          p.el = v; slot.appendChild(v);
          var tryPlay = v.play && v.play();
          if (tryPlay && tryPlay.catch) tryPlay.catch(function () {});
          return;
        }
        var f = document.createElement('iframe');
        f.src = 'https://www.youtube-nocookie.com/embed/' + id + '?' + [
          'autoplay=1', 'mute=1', 'controls=0', 'start=' + from, 'loop=1', 'playlist=' + id,
          'modestbranding=1', 'rel=0', 'playsinline=1', 'iv_load_policy=3',
          'disablekb=1', 'fs=0', 'enablejsapi=1',
          'origin=' + encodeURIComponent(location.origin)
        ].join('&');
        f.title = '';
        f.setAttribute('aria-hidden', 'true');
        f.setAttribute('tabindex', '-1');
        f.setAttribute('allow', 'autoplay; encrypted-media');
        f.addEventListener('load', function () {
          var tries = 0;
          var knock = function () {
            try { f.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 'preview' }), '*'); } catch (err) {}
            ytSend(f, 'addEventListener');
          };
          knock();
          p.knock = setInterval(function () {
            if (p.answered || ++tries > 24 || live !== p) { clearInterval(p.knock); return; }
            knock();
          }, 250);
        });
        p.el = f; slot.appendChild(f);
      }, PREVIEW_DELAY);
    };

    window.addEventListener('message', function (e) {
      if (!live || !live.el || live.el.tagName !== 'IFRAME' || e.source !== live.el.contentWindow) return;
      var data; try { data = JSON.parse(e.data); } catch (err) { return; }
      var p = live;
      p.answered = true;
      if (data && data.event === 'onError') { stopPreview(); return; }
      var info = data && data.info;
      var state = (data && data.event === 'onStateChange') ? info
                : (info && typeof info.playerState !== 'undefined') ? info.playerState : null;
      if (state === 1 && !p.slot.classList.contains('is-playing')) {
        p.slot.classList.add('is-playing');
        var from = p.link.hasAttribute('data-vertical') ? 1 : 8;
        // Keep it a short preview: jump back to the start of the stretch.
        p.loop = setInterval(function () { if (live === p) ytSend(p.el, 'seekTo', [from, true]); }, PREVIEW_LENGTH * 1000);
      }
    });

    allFilms.forEach(function (link) {
      link.addEventListener('mouseenter', function () {
        if (live && live.link === link) return;
        stopPreview(); startPreview(link);
      });
      link.addEventListener('mouseleave', function () { if (live && live.link === link) stopPreview(); });
      link.addEventListener('click', stopPreview);
    });
    window.addEventListener('blur', stopPreview);
    document.addEventListener('visibilitychange', function () { if (document.hidden) stopPreview(); });
  }

  /* 13. Languages ---------------------------------------------------------
     The switch in the header is a plain <details> list of links, so it works
     without this script. Here it closes on a click outside or Escape, and a
     visitor whose browser asks for another language we have gets one small
     offer at the bottom of the screen. It never redirects. Picking a language
     or saying no thanks is remembered, and the offer doesn't come back. */
  var langSwitch = document.querySelector('[data-lang-switch]');
  if (langSwitch) {
    var store = function (code) { try { localStorage.setItem('ss-lang', code); } catch (e) {} };
    var stored = null;
    try { stored = localStorage.getItem('ss-lang'); } catch (e) {}
    var langLinks = Array.prototype.slice.call(langSwitch.querySelectorAll('a[data-lang]'));
    var current = 'en';
    var byCode = {};
    langLinks.forEach(function (a) {
      byCode[a.getAttribute('data-lang')] = a;
      if (a.hasAttribute('aria-current')) current = a.getAttribute('data-lang');
      a.addEventListener('click', function () { store(a.getAttribute('data-lang')); });
    });
    document.addEventListener('click', function (e) {
      if (langSwitch.open && (!langSwitch.contains(e.target) || e.target === langSwitch)) langSwitch.open = false;
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && langSwitch.open) {
        langSwitch.open = false;
        langSwitch.querySelector('summary').focus();
      }
    });

    var wanted = null;
    var prefs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ''];
    for (var i = 0; i < prefs.length && !wanted; i++) {
      var p = String(prefs[i]).toLowerCase();
      if (/^zh-(tw|hk|mo|hant)/.test(p)) continue; // traditional Chinese readers: no simplified offer
      var base = p.split('-')[0];
      if (byCode[base]) wanted = base;
    }
    if (!stored && wanted && wanted !== current) {
      var link = byCode[wanted];
      var offer = document.createElement('div');
      offer.className = 'lang-offer';
      offer.setAttribute('lang', link.getAttribute('lang'));
      if (wanted === 'ar') offer.setAttribute('dir', 'rtl');
      offer.innerHTML = '<a class="lang-offer-go"></a><button type="button" class="lang-offer-no label"></button>';
      var go = offer.querySelector('a');
      go.href = link.getAttribute('href') + window.location.search + window.location.hash;
      go.textContent = link.getAttribute('data-offer');
      go.addEventListener('click', function () { store(wanted); });
      var no = offer.querySelector('button');
      no.textContent = link.getAttribute('data-no');
      no.addEventListener('click', function () {
        store(current);
        offer.classList.remove('is-in');
        setTimeout(function () { offer.remove(); }, 500);
      });
      document.body.appendChild(offer);
      setTimeout(function () { offer.classList.add('is-in'); }, 900);
    }
  }
})();
