// Gridhaven plays in landscape. The Android and iOS apps lock the screen
// sideways themselves; in a phone's browser held upright this asks the player
// to turn the phone, and where the browser allows it, offers full screen
// locked to landscape. The player can still choose to play upright.
const KEY = 'gridhaven-upright-ok';

export function initRotateHint() {
  const el = document.getElementById('rotate');
  if (!el) return;
  // the apps load the game from a file: address and handle orientation natively
  if (location.protocol === 'file:' || window.GRIDHAVEN_APP) { el.remove(); return; }
  let dismissed = false;
  try { dismissed = sessionStorage.getItem(KEY) === '1'; } catch { /* storage blocked */ }
  if (dismissed) { el.remove(); return; }

  const full = el.querySelector('[data-act="full"]');
  const canLock = !!(document.fullscreenEnabled && screen.orientation && screen.orientation.lock);
  if (!canLock) full.remove();

  const close = () => {
    try { sessionStorage.setItem(KEY, '1'); } catch { /* storage blocked */ }
    el.remove();
  };
  el.querySelector('[data-act="upright"]').addEventListener('click', close);
  if (canLock) full.addEventListener('click', async () => {
    try {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      await screen.orientation.lock('landscape');
    } catch { /* the browser said no: turning the phone still works */ }
  });
}
