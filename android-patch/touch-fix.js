/* Touch, Dynamic Toolbar Offset & External Storage Helper for Twine 2 Android */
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

  // Dynamically measure the wrapped top toolbar height and push content & popups below it
  function syncToolbarOffset() {
    const toolbar = document.querySelector('.route-toolbar');
    const toolbarHeight = toolbar ? Math.ceil(toolbar.getBoundingClientRect().height) : 135;
    document.documentElement.style.setProperty('--twine-toolbar-h', toolbarHeight + 'px');

    // Push any fixed/absolute route container below the toolbar
    const root = document.getElementById('root');
    if (root) {
      Array.from(root.children).forEach((child) => {
        if (child !== toolbar && !child.classList.contains('route-toolbar')) {
          child.style.position = 'fixed';
          child.style.top = toolbarHeight + 'px';
          child.style.bottom = '0px';
          child.style.left = '0px';
          child.style.right = '0px';
          child.style.height = 'calc(100% - ' + toolbarHeight + 'px)';
          child.style.overflow = 'auto';
        }
      });
    }

    // Push all open dialogs, Go To boxes, Rename popups, and Passage Editors below the toolbar
    const popups = document.querySelectorAll(
      '[role="dialog"], .dialog-card, .card, .modal-dialog, .passage-edit-dialog, .go-to-dialog'
    );
    popups.forEach((el) => {
      // Skip story cards in the main list and passage cards on the map
      if (el.closest('.story-list-route') && !el.closest('[role="dialog"]')) return;
      if (el.classList.contains('passage-card')) return;

      const rect = el.getBoundingClientRect();
      if (rect.top < toolbarHeight) {
        el.style.position = 'fixed';
        el.style.top = (toolbarHeight + 4) + 'px';
        el.style.left = '8px';
        el.style.right = '8px';
        el.style.width = 'calc(100vw - 16px)';
        el.style.maxWidth = 'calc(100vw - 16px)';
        el.style.maxHeight = 'calc(100% - ' + (toolbarHeight + 12) + 'px)';
        el.style.zIndex = '9500';
        el.style.overflowY = 'auto';
      }
    });
  }

  function startLayoutObserver() {
    syncToolbarOffset();
    const observer = new MutationObserver(() => syncToolbarOffset());
    observer.observe(document.body, { childList: true, subtree: true, attributes: true });
    window.addEventListener('resize', syncToolbarOffset);
    setInterval(syncToolbarOffset, 400);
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
      if (target.closest('[role="dialog"], .dialog-card, textarea, input, button, .CodeMirror, .cm-editor')) {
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
    startLayoutObserver();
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
