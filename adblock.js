(function () {
    'use strict';

    if (window.__adShieldInjected) {
        return;
    }
    window.__adShieldInjected = true;

    // -------------------------------------------------------------------------
    // 1. Background playback support: override visibility APIs
    // -------------------------------------------------------------------------
    const defineReadOnlyProperty = (target, prop, value) => {
        try {
            Object.defineProperty(target, prop, {
                get: () => value,
                configurable: true
            });
        } catch (_) {
            // Ignore non-configurable environments
        }
    };

    defineReadOnlyProperty(document, 'hidden', false);
    defineReadOnlyProperty(document, 'webkitHidden', false);
    defineReadOnlyProperty(document, 'visibilityState', 'visible');
    defineReadOnlyProperty(document, 'webkitVisibilityState', 'visible');

    const blockedEvents = new Set(['visibilitychange', 'webkitvisibilitychange']);

    const stopVisibilityEvent = (event) => {
        event.stopImmediatePropagation();
        event.stopPropagation();
    };

    for (const eventName of blockedEvents) {
        window.addEventListener(eventName, stopVisibilityEvent, true);
        document.addEventListener(eventName, stopVisibilityEvent, true);
    }

    const originalAddEventListener = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (type, listener, options) {
        if (typeof type === 'string' && blockedEvents.has(type.toLowerCase())) {
            return;
        }
        return originalAddEventListener.call(this, type, listener, options);
    };

    // Track whether media was actively playing right before app backgrounding
    let lastActivePlaybackAt = 0;

    document.addEventListener(
        'timeupdate',
        (event) => {
            const target = event.target;
            if (target && target.tagName === 'VIDEO' && !target.paused && !target.ended) {
                lastActivePlaybackAt = Date.now();
            }
        },
        true
    );

    window.__adshieldResumeIfInterrupted = () => {
        const video = document.querySelector('#movie_player video') || document.querySelector('video');
        if (!video) {
            return;
        }
        const wasPlayingRecently = Date.now() - lastActivePlaybackAt < 2000;
        if (wasPlayingRecently && video.paused && !video.ended) {
            video.play().catch(() => {});
        }
    };

    // -------------------------------------------------------------------------
    // 2. Hide mobile YouTube ad slots via injected stylesheet
    // -------------------------------------------------------------------------
    const AD_CSS = `
        ytm-promoted-sparkles-web-renderer,
        ytm-ad-slot-renderer,
        ytm-companion-slot-renderer,
        .ad-showing .ytp-ad-player-overlay-layout,
        .ytp-ad-overlay-container,
        .ytp-ad-message-container {
            display: none !important;
            visibility: hidden !important;
            opacity: 0 !important;
            height: 0 !important;
            max-height: 0 !important;
            pointer-events: none !important;
        }
    `;

    const ensureAdStyles = () => {
        if (document.getElementById('adshield-ios-styles')) {
            return;
        }
        const parent = document.head || document.documentElement;
        if (!parent) {
            return;
        }
        const style = document.createElement('style');
        style.id = 'adshield-ios-styles';
        style.textContent = AD_CSS;
        parent.appendChild(style);
    };

    ensureAdStyles();
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', ensureAdStyles, { once: true });
    }

    // -------------------------------------------------------------------------
    // 3. Fast 100ms ad-skipping & fast-forwarding loop on #movie_player
    // -------------------------------------------------------------------------
    const SKIP_SELECTORS = [
        '.ytp-skip-ad-button',
        '.ytp-ad-skip-button-modern',
        '.ytp-ad-skip-button'
    ];
    const SKIP_TEXT_TOKENS = ['skip', 'preskoči'];

    const isClickableSkipButton = (element) => {
        if (!element || !element.isConnected || element.disabled) {
            return false;
        }
        if (element.getAttribute('aria-disabled') === 'true') {
            return false;
        }
        if (element.style && element.style.display === 'none') {
            return false;
        }

        // If hidden solely because our stylesheet hides .ytp-ad-player-overlay-layout,
        // still allow clicking once YouTube itself unhides the button element.
        if (element.closest('.ytp-ad-player-overlay-layout')) {
            const hiddenAncestor = element.closest('[hidden], [style*="display: none"], [style*="display:none"]');
            return !hiddenAncestor;
        }

        const style = window.getComputedStyle(element);
        if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
            return false;
        }
        const rect = element.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
    };

    const clickVisibleSkipButtons = (player) => {
        const selectorMatches = document.querySelectorAll(SKIP_SELECTORS.join(','));
        for (const button of selectorMatches) {
            if (isClickableSkipButton(button)) {
                button.click();
            }
        }

        const scope = player || document;
        const buttons = scope.querySelectorAll('button');
        for (const button of buttons) {
            const text = (button.innerText || button.textContent || '').trim();
            if (!text || text.length > 40) {
                continue;
            }
            const lower = text.toLowerCase();
            if (SKIP_TEXT_TOKENS.some((token) => lower.includes(token)) && isClickableSkipButton(button)) {
                button.click();
            }
        }
    };

    let wasAdPlaying = false;

    setInterval(() => {
        ensureAdStyles();

        const player = document.querySelector('#movie_player');
        if (!player) {
            return;
        }

        const isAd =
            player.classList.contains('ad-showing') ||
            player.classList.contains('ad-interrupting');

        const video = player.querySelector('video') || document.querySelector('video');

        if (isAd) {
            wasAdPlaying = true;

            if (video) {
                video.muted = true;

                try {
                    video.playbackRate = 16;
                } catch (_) {
                    try {
                        video.playbackRate = 8;
                    } catch (_) {
                        // Fallback if browser clamps playbackRate
                    }
                }

                if (
                    video.readyState >= 2 &&
                    Number.isFinite(video.duration) &&
                    video.duration > 0 &&
                    video.duration < 120 &&
                    video.currentTime < video.duration - 0.1
                ) {
                    try {
                        video.currentTime = video.duration - 0.05;
                    } catch (_) {
                        // Ignore transient seek errors while media initializes
                    }
                }
            }

            clickVisibleSkipButtons(player);
        } else if (wasAdPlaying) {
            wasAdPlaying = false;
            if (video) {
                video.playbackRate = 1;
                video.muted = false;
            }
        }
    }, 100);
})();
