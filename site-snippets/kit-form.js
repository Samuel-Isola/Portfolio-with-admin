(function () {
  var forms = document.querySelectorAll('form[data-kit-form]');
  var REPLY = { whatsapp: 'on WhatsApp', call: 'with a call', sms: 'by text message', email: 'by email' };
  Array.prototype.forEach.call(forms, function (form) {
    var started = Date.now();
    var trap = document.createElement('input');
    trap.name = 'website'; trap.tabIndex = -1; trap.autocomplete = 'off';
    trap.setAttribute('aria-hidden', 'true');
    trap.style.cssText = 'position:absolute;left:-9999px;width:1px;height:1px;opacity:0';
    form.appendChild(trap);
    var status = form.querySelector('[data-kit-status]');
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var btn = form.querySelector('button[type=submit], button:not([type])');
      var data = Object.fromEntries(new FormData(form));
      if (!data.phone && !data.email) {
        if (status) status.textContent = 'Please add a phone number or an email address so we can reply.';
        return;
      }
      data.type = form.dataset.type || 'enquiry';
      data.page = document.body.dataset.page || location.pathname;
      data.startedAt = started;
      if (btn) btn.disabled = true;
      if (status) status.textContent = 'Sending...';
      fetch('/api/form', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
        .then(function (r) { return r.json().then(function (d) { if (!r.ok) throw new Error(d.error || 'Your message did not send.'); }); })
        .then(function () {
          var how = REPLY[data.prefers] || (data.email && !data.phone ? REPLY.email : '');
          form.reset();
          if (status) status.textContent = form.dataset.success || ('Thanks, your message is in. We will reply ' + (how || 'soon') + '.');
        })
        .catch(function (e) { if (status) status.textContent = e.message + ' Please try again, or use one of the contact links on this page.'; })
        .then(function () { if (btn) btn.disabled = false; });
    });
  });
})();
