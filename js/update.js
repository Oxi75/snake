// Update-Prüfung: registriert den Service Worker, sucht beim Öffnen und bei der Rückkehr
// in die App nach einer neuen Version und bietet sie in einem kleinen Hinweisfenster an.

let toast = null;

function showToast(onUpdate) {
  if (toast) return;
  toast = document.createElement('div');
  toast.className = 'update-toast';
  toast.setAttribute('role', 'status');
  toast.innerHTML =
    '<span class="update-text">Neue Version verfügbar</span>' +
    '<button type="button" class="win-btn update-later">Später</button>' +
    '<button type="button" class="win-btn update-now">Aktualisieren</button>';
  toast.querySelector('.update-later').addEventListener('click', () => {
    toast.remove();
    toast = null;
  });
  toast.querySelector('.update-now').addEventListener('click', onUpdate);
  document.body.append(toast);
  requestAnimationFrame(() => toast?.classList.add('show'));
}

/**
 * @param {{ beforeReload?: () => (boolean|Promise<boolean>|void) }} [opts]
 *   beforeReload darf false liefern, um das Update abzubrechen (z. B. laufendes Spiel).
 */
export function initUpdates({ beforeReload } = {}) {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  let requested = false;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (requested) location.reload();
  });

  navigator.serviceWorker.register('sw.js').then((reg) => {
    const offer = () => showToast(async () => {
      const ok = await beforeReload?.();
      if (ok === false) return;
      const waiting = reg.waiting;
      if (!waiting) return;
      requested = true;
      toast?.querySelector('.update-now')?.setAttribute('disabled', '');
      waiting.postMessage('SKIP_WAITING');
    });

    // Neue Version wartet schon (z. B. beim letzten Besuch geladen).
    if (reg.waiting && navigator.serviceWorker.controller) offer();

    reg.addEventListener('updatefound', () => {
      const sw = reg.installing;
      sw?.addEventListener('statechange', () => {
        // Nur anbieten, wenn bereits eine Version läuft – nicht bei der Erstinstallation.
        if (sw.state === 'installed' && navigator.serviceWorker.controller) offer();
      });
    });

    const check = () => reg.update().catch(() => {});
    check();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') check();
    });
  }).catch(() => {});
}
