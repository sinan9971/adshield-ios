// ==UserScript==
// @name         AdShield iOS - YouTube Ad Blocker & Background Play
// @namespace    https://adshield.local/
// @version      1.0.0
// @description  Blocks mobile YouTube ads and keeps audio playing when screen locks on iOS Safari
// @match        *://m.youtube.com/*
// @match        *://www.youtube.com/*
// @run-at       document-start
// ==/UserScript==

(() => {
  'use strict';

  if (window.__adShieldIosActive) {
    return;
  }
  window.__adShieldIosActive = true;

  // =========================================================================
  // 1. iOS Safari Background Playback (Page Visibility API Override)
  // =========================================================================
  const defineProp = (obj, prop, value) => {
    try {
      Object.defineProperty(obj, prop, {
        get: () => value,
        configurable: true
      });
    } catch (_) {}
  };

  defineProp(document, 'hidden', false);
  defineProp(document, 'visibilityState', 'visible');
  defineProp(document, 'webkitHidden', false);
  defineProp(document, 'webkitVisibilityState', 'visible');

  const stopVisibilityPropagation = (event) => {
    event.stopImmediatePropagation();
  };

  const visibilityEvents = ['visibilitychange', 'pagehide', 'webkitvisibilitychange'];
  for (const eventName of visibilityEvents) {
    window.addEventListener(eventName, stopVisibilityPropagation, true);
    document.addEventListener(eventName, stopVisibilityPropagation, true);
  }

  // =========================================================================
  // 2. Cosmetic Ad Hiding (CSS Injection)
  // =========================================================================
  const STYLE_ID = 'adshield-ios-cosmetic-styles';

  function injectCosmeticCss() {
    if (document.getElementById(STYLE_ID)) return;
    const container = document.head || document.documentElement;
    if (!container) return;

    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      ytm-promoted-sparkles-web-renderer,
      ytm-ad-slot-renderer,
      ytm-companion-slot-renderer,
      .ad-showing .ytp-ad-player-overlay-layout {
        display: none !important;
        visibility: hidden !important;
        height: 0 !important;
        min-height: 0 !important;
        margin: 0 !important;
        padding: 0 !important;
        pointer-events: none !important;
      }
    `;
    container.appendChild(style);
  }

  injectCosmeticCss();

  // =========================================================================
  // 3. Video Ad Fast-Forward & Skip Loop (every 100ms)
  // =========================================================================
  let inAdState = false;
  let originalPlaybackRate = 1;
  let originalMuted = false;
  let adStallStartTime = 0;

  function dispatchRealisticClick(element) {
    if (!element) return;
    const opts = { bubbles: true, cancelable: true, view: window };
    const sequence = ['pointerover', 'pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'];

    for (const type of sequence) {
      try {
        if (type.startsWith('pointer') && typeof PointerEvent === 'function') {
          element.dispatchEvent(new PointerEvent(type, opts));
        } else {
          element.dispatchEvent(new MouseEvent(type, opts));
        }
      } catch (_) {}
    }

    try {
      element.click();
    } catch (_) {}
  }

  function clickVisibleSkipButtons(player) {
    if (!player) return;

    const selectors = [
      '.ytp-skip-ad-button',
      '.ytp-ad-skip-button-modern',
      '.ytp-ad-skip-button'
    ];

    const candidates = Array.from(player.querySelectorAll(selectors.join(', ')));

    const buttons = player.querySelectorAll('button');
    for (const btn of buttons) {
      if (!candidates.includes(btn)) {
        const text = (btn.textContent || '').trim().toLowerCase();
        if (text.includes('skip') || text.includes('preskoči')) {
          candidates.push(btn);
        }
      }
    }

    for (const btn of candidates) {
      if (btn && btn.offsetParent !== null) {
        dispatchRealisticClick(btn);
        const innerSpan = btn.querySelector('span');
        if (innerSpan) {
          dispatchRealisticClick(innerSpan);
        }
      }
    }
  }

  function processAds() {
    injectCosmeticCss();

    const player = document.getElementById('movie_player');
    if (!player) return;

    const video = player.querySelector('video') || document.querySelector('video');
    if (!video) return;

    const isAdShowing =
      player.classList.contains('ad-showing') ||
      player.classList.contains('ad-interrupting');

    if (isAdShowing) {
      if (!inAdState) {
        inAdState = true;
        if (typeof video.playbackRate === 'number' && video.playbackRate <= 4) {
          originalPlaybackRate = video.playbackRate || 1;
        }
        originalMuted = video.muted;
      }

      // Mute ad audio and accelerate playback
      video.muted = true;
      try {
        video.playbackRate = 16;
      } catch (_) {
        try {
          video.playbackRate = 8;
        } catch (_) {
          try {
            video.playbackRate = 4;
          } catch (_) {}
        }
      }

      // Anti-stall guard if buffering pauses at 0:00
      if (video.currentTime === 0) {
        if (adStallStartTime === 0) adStallStartTime = Date.now();
      } else {
        adStallStartTime = 0;
      }

      const isStalled = adStallStartTime > 0 && (Date.now() - adStallStartTime > 1500);

      if (!isStalled) {
        // Safely jump to near end ONLY when metadata/frame is ready and duration < 120s
        const isReady = video.readyState >= 2;
        const isSafeDuration =
          !isNaN(video.duration) &&
          isFinite(video.duration) &&
          video.duration > 0 &&
          video.duration < 120;

        if (isReady && isSafeDuration) {
          try {
            video.currentTime = Math.max(0, video.duration - 0.05);
          } catch (_) {}
        }
      }

      if (video.paused) {
        video.play().catch(() => {});
      }

      clickVisibleSkipButtons(player);
    } else if (inAdState) {
      // Ad ended: immediately restore normal playback rate and unmute
      inAdState = false;
      adStallStartTime = 0;
      try {
        video.playbackRate = originalPlaybackRate || 1;
        video.muted = originalMuted || false;
        if (video.paused) {
          video.play().catch(() => {});
        }
      } catch (_) {}
    }
  }

  setInterval(processAds, 100);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      injectCosmeticCss();
      processAds();
    });
  } else {
    processAds();
  }
})();
