(() => {
	"use strict";

	const KEY = "tr_consent_v1";
	const DAYS = 180;
	const trackingSrc = new URL("tracking.js", document.currentScript.src).href;

	const read = () => {
		try {
			const v = JSON.parse(localStorage.getItem(KEY));
			if (!v || typeof v.analytics !== "boolean" || !v.ts) return null;
			if (Date.now() - v.ts > DAYS * 864e5) return null;
			return v;
		} catch {
			return null;
		}
	};
	const write = (analytics) => {
		try {
			localStorage.setItem(KEY, JSON.stringify({ analytics, ts: Date.now() }));
		} catch {
		}
	};

	const clearAnalyticsCookies = () => {
		const names = document.cookie.split(";").map((c) => c.split("=")[0].trim());
		const match = /^(_ga|_gid|_gat|_gcl|_clck|_clsk|CLID|ANONCHK|MR|MUID|SM|SRM_)/;
		const host = location.hostname.split(".");
		const domains = ["", ...host.map((_, i) => "." + host.slice(i).join("."))];
		names.filter((n) => match.test(n)).forEach((n) => {
			domains.forEach((d) => {
				document.cookie = `${n}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${d ? "; domain=" + d : ""}`;
			});
		});
	};

	let loaded = false;
	const loadTracking = () => {
		if (loaded) return;
		loaded = true;
		const s = document.createElement("script");
		s.src = trackingSrc;
		s.async = true;
		document.head.appendChild(s);
		const counter = document.createElement("script");
		counter.src = new URL("../../site-snippets/kit-track.js", trackingSrc).href;
		counter.async = true;
		document.head.appendChild(counter);
	};

	let bar = null;
	const hide = () => {
		if (bar) bar.hidden = true;
	};
	const build = () => {
		bar = document.createElement("section");
		bar.className = "consent";
		bar.setAttribute("aria-labelledby", "consent-title");
		bar.innerHTML =
			'<h2 id="consent-title" tabindex="-1">Can I count visits?</h2>' +
			"<p>I'd like to use Google Analytics, Microsoft Clarity and a simple visit counter to see which parts of this site confuse people, so I can fix them. " +
			"Nothing runs unless you say yes, and I never record what you type into forms. " +
			'<a class="text-link" href="' +
			privacyHref() +
			'">Privacy notice</a></p>' +
			'<div class="cluster">' +
			'<button type="button" class="btn btn--primary" data-consent="yes">Yes, that\'s fine</button>' +
			'<button type="button" class="btn btn--ghost" data-consent="no">No thanks</button>' +
			"</div>";
		bar.addEventListener("click", (e) => {
			const b = e.target.closest("[data-consent]");
			if (!b) return;
			decide(b.dataset.consent === "yes");
		});
		document.body.appendChild(bar);
	};
	const privacyHref = () => {
		const link = document.querySelector('a[href$="privacy.html"]');
		return link ? link.getAttribute("href") : "privacy.html";
	};
	const show = (focus) => {
		if (!bar) build();
		bar.hidden = false;
		if (focus) bar.querySelector("h2").focus();
	};

	const decide = (yes) => {
		const wasOn = loaded;
		write(yes);
		hide();
		if (yes) {
			loadTracking();
		} else if (wasOn) {
			try {
				window.clarity && window.clarity("consent", false);
			} catch {
			}
			clearAnalyticsCookies();
			location.reload();
		}
	};

	window.TRConsent = { open: () => show(true), state: () => (read() || {}).analytics };

	const start = () => {
		document.addEventListener("click", (e) => {
			if (e.target.closest("[data-consent-open]")) show(true);
		});
		const saved = read();
		if (saved) {
			if (saved.analytics) loadTracking();
			return;
		}
		if (navigator.globalPrivacyControl === true) return;
		show(false);
	};

	if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
	else start();
})();
