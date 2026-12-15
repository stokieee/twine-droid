/* Touch & Viewport Helper for Twine 2 Android */
(function () {
  // 1. Lock viewport scaling so tapping rapidly doesn't zoom the UI chrome
  function enforceViewport() {
    let meta = document.querySelector('meta[name="viewport"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'viewport';
      document.head.appendChild(meta);
    }
    meta.content = 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover';
  }

  // 2. Translate touch events to pointer/mouse events on the story map canvas
  function enableTouchMapNavigation() {
    let isPanning = false;
    let startX = 0;
    let startY = 0;
    let scrollLeft = 0;
    let scrollTop = 0;

    document.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1) return;
      const target = e.target;

      // Ignore touches inside open modals, inputs, or buttons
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

  // 3. Support double-tap to open passages on touchscreens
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

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      enforceViewport();
      enableTouchMapNavigation();
      enableDoubleTapPassage();
    });
  } else {
    enforceViewport();
    enableTouchMapNavigation();
    enableDoubleTapPassage();
  }
})();
