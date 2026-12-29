// Counts this visit: which page, and the site it came from. It goes to our own server, without cookies and without what comes after the # in the address.
// lib/server/usage.js has the whole list of what can be counted.
(() => {
  // Somebody turned it off in the app's settings, in this browser.
  const off = (() => { try { return localStorage.getItem('bisnonno-uncounted') === 'true'; } catch { return false; } })();
  if (off || navigator.globalPrivacyControl || navigator.doNotTrack === '1' || !navigator.sendBeacon) return;
  const host = (() => { try { return new URL(document.referrer).hostname; } catch { return ''; } })(), q = new URLSearchParams(location.search);
  navigator.sendBeacon('/api/usage/', JSON.stringify({ name: 'screen_view', path: location.pathname, ...(host && host !== location.hostname && { from: host }), source: q.get('utm_source') ?? undefined, medium: q.get('utm_medium') ?? undefined, campaign: q.get('utm_campaign') ?? undefined }));
})();
