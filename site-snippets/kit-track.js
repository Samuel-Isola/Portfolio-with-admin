(function () {
  try { if (localStorage.getItem('kit:notrack')) return; } catch (e) {}
  var URL_ = '/api/track';
  function send(body) {
    var data = JSON.stringify(body);
    if (navigator.sendBeacon && navigator.sendBeacon(URL_, data)) return;
    fetch(URL_, { method: 'POST', body: data, keepalive: true }).catch(function () {});
  }
  function source() {
    var q = new URLSearchParams(location.search).get('utm_source');
    var r = '';
    try { r = document.referrer ? new URL(document.referrer).hostname : ''; } catch (e) {}
    if (r === location.hostname) return '';
    var s = (q || r).toLowerCase();
    if (!s) return 'direct';
    var known = { instagram: 'instagram', whatsapp: 'whatsapp', 'wa.me': 'whatsapp', google: 'google', facebook: 'facebook', 'fb.': 'facebook', tiktok: 'tiktok' };
    for (var k in known) if (s.indexOf(k) > -1) return known[k];
    return 'other';
  }
  var b = document.body;
  var path = location.pathname.replace(/index\.html$/, '').replace(/\.html$/, '').replace(/\/+$/, '');
  var page = (b && b.dataset.page) || path.split('/').pop() || 'home';
  send({ e: 'view', p: page, s: source() });
  if (b && b.dataset.item) send({ e: 'item', i: b.dataset.item });
  document.addEventListener('click', function (ev) {
    var a = ev.target.closest && ev.target.closest('a, button');
    if (!a) return;
    var href = a.getAttribute('href') || '';
    var ch = /wa\.me|api\.whatsapp\.com|whatsapp:/.test(href) ? 'whatsapp' : /^tel:/i.test(href) ? 'call' : /^sms:/i.test(href) ? 'sms' : /^mailto:/i.test(href) ? 'email' : '';
    if (ch) send({ e: 'tap', c: ch });
    if (a.dataset.item) send({ e: 'item', i: a.dataset.item });
  }, true);
})();
