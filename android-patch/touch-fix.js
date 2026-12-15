/* Touch, Viewport, Popup Dismiss & External Storage Helper for Twine 2 Android */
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

  // Close Go To / Rename / Tags popups when tapping empty grid space
  function enableTapOutsideToClosePopups() {
    document.addEventListener('touchstart', function (e) {
      const target = e.target;
      if (target.closest('.card-button-card, .menu-card, [role="dialog"], .dialog-card, .top-bar, .route-toolbar, [role="tablist"], [role="tabpanel"]')) {
        return;
      }
      if (document.querySelector('.card-button-card, .menu-card')) {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true }));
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
      if (target.closest('[role="dialog"], .dialog-card, .card-button-card, textarea, input, button, .CodeMirror, .cm-editor')) {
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
    enableTapOutsideToClosePopups();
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
