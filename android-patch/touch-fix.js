/* Touch, Viewport, Popup Close Button & External Storage Helper for Twine 2 Android */
(function () {
  function enforceViewport() {
    let meta = document.querySelector('meta[name="viewport"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'viewport';
      document.head.appendChild(meta);
    }
    meta.content = 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover';
  }

  function dismissAllPopups(forceHideEl) {
    const esc = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true });
    if (document.activeElement) document.activeElement.dispatchEvent(esc);
    document.dispatchEvent(esc);
    window.dispatchEvent(esc);
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    document.body.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    // Fallback: if Twine still leaves the popup visible, hide it so it never gets stuck
    if (forceHideEl) {
      setTimeout(() => {
        if (document.body.contains(forceHideEl)) {
          forceHideEl.style.display = 'none';
        }
      }, 80);
    }
  }

  // Inject a visible X close button onto any floating popup (Go To, Rename, Tags, etc.)
  function attachPopupCloseButtons() {
    const popups = document.querySelectorAll(
      '[data-popper-placement], .card-button-card, .menu-card, .card:not(.passage-card):not(.story-card)'
    );
    popups.forEach((popup) => {
      if (popup.querySelector('.twine-mobile-close-btn')) return;
      if (popup.closest('.story-list-route') && !popup.closest('[role="dialog"]')) return;

      popup.style.position = popup.style.position || 'relative';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'twine-mobile-close-btn';
      btn.textContent = '✕';
      btn.style.cssText =
        'position:absolute;top:6px;right:6px;z-index:99999;width:30px;height:30px;' +
        'border:none;border-radius:50%;background:#444;color:#fff;font-size:15px;' +
        'line-height:30px;text-align:center;padding:0;cursor:pointer;';
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        dismissAllPopups(popup);
      });
      popup.appendChild(btn);
    });
  }

  function enablePopupHelpers() {
    const observer = new MutationObserver(() => attachPopupCloseButtons());
    observer.observe(document.body, { childList: true, subtree: true });

    document.addEventListener('touchstart', function (e) {
      const target = e.target;
      if (target.closest('[data-popper-placement], .card-button-card, .menu-card, [role="dialog"], .dialog-card, .top-bar, .route-toolbar, [role="tablist"], [role="tabpanel"]')) {
        return;
      }
      if (document.querySelector('[data-popper-placement], .card-button-card, .menu-card')) {
        dismissAllPopups(null);
      }
    }, { passive: true });
  }

  function enableTouchMapNavigation() {
    let isPanning = false;
    let startX = 0;
    let startY = 0;
    let scrollLeft = 0;
    let scrollTop = 0;

    document.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1) return;
      const target = e.target;
      if (target.closest('[data-popper-placement], [role="dialog"], .dialog-card, .card-button-card, textarea, input, button, .CodeMirror, .cm-editor')) {
        return;
      }
      const mapContainer = target.closest('.story-map, main, [data-testid="story-map"]');
      if (mapContainer && !target.closest('.passage-card')) {
        isPanning = true;
        startX = e.touches[0].pageX - mapContainer.offsetLeft;
        startY = e.touches[0].pageY - mapContainer.offsetTop;
        scrollLeft = mapContainer.scrollLeft;
        scrollTop = mapContainer.scrollTop;
      }
    }, { passive: true });

    document.addEventListener('touchmove', function (e) {
      if (!isPanning || e.touches.length !== 1) return;
      const mapContainer = e.target.closest('.story-map, main, [data-testid="story-map"]');
      if (!mapContainer) return;
      const x = e.touches[0].pageX - mapContainer.offsetLeft;
      const y = e.touches[0].pageY - mapContainer.offsetTop;
      mapContainer.scrollLeft = scrollLeft - (x - startX);
      mapContainer.scrollTop = scrollTop - (y - startY);
    }, { passive: true });

    document.addEventListener('touchend', function () {
      isPanning = false;
    }, { passive: true });
  }

  function enableDoubleTapPassage() {
    let lastTap = 0;
    let lastTarget = null;

    document.addEventListener('touchend', function (e) {
      const card = e.target.closest('.passage-card');
      if (!card) return;
      const now = Date.now();
      if (lastTarget === card && (now - lastTap) < 350) {
        e.preventDefault();
        card.dispatchEvent(new MouseEvent('dblclick', {
          bubbles: true,
          cancelable: true,
          view: window
        }));
        lastTap = 0;
        lastTarget = null;
      } else {
        lastTap = now;
        lastTarget = card;
      }
    }, { passive: false });
  }

  function enableMainStorageTwineFolder() {
    const origClick = HTMLAnchorElement.prototype.click;

    HTMLAnchorElement.prototype.click = function () {
      if (this.href && this.href.startsWith('blob:') && this.download) {
        const filename = this.download || 'twine-story.html';
        const blobUrl = this.href;

        fetch(blobUrl)
          .then((res) => res.text())
          .then(async (textContent) => {
            const cap = window.Capacitor;
            if (cap && cap.Plugins && cap.Plugins.Filesystem) {
              const { Filesystem } = cap.Plugins;
              try {
                await Filesystem.mkdir({
                  path: 'Twine/media',
                  directory: 'EXTERNAL_STORAGE',
                  recursive: true
                });
              } catch (e) {}

              await Filesystem.writeFile({
                path: 'Twine/' + filename,
                data: textContent,
                directory: 'EXTERNAL_STORAGE',
                encoding: 'utf8'
              });
              alert('Saved to main storage: Twine/' + filename);
            } else {
              alert('Storage plugin not ready yet.');
            }
          })
          .catch((err) => {
            alert('Could not save to Twine folder (enable All Files Access in Settings): ' + err.message);
          });
        return;
      }
      return origClick.apply(this, arguments);
    };
  }

  function enableMediaFolderBridge() {
    const origOpen = window.open;
    window.open = function () {
      const win = origOpen.apply(this, arguments);
      if (win) {
        setTimeout(() => {
          try {
            if (win.document && win.document.head && !win.document.querySelector('base')) {
              const base = win.document.createElement('base');
              base.href = 'https://localhost/_capacitor_file_/storage/emulated/0/Twine/';
              win.document.head.prepend(base);
            }
          } catch (e) {}
        }, 150);
      }
      return win;
    };
  }

  function init() {
    enforceViewport();
    enablePopupHelpers();
    enableTouchMapNavigation();
    enableDoubleTapPassage();
    enableMainStorageTwineFolder();
    enableMediaFolderBridge();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
