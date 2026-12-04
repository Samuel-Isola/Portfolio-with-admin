(() => {
	"use strict";
	if (window.TRTrack) return;

	const GTM_ID = "GTM-KD468KNB";
	const dl = (window.dataLayer = window.dataLayer || []);
	const gtag = function () {
		dl.push(arguments);
	};
	const body = document.body;
	const pageType = body.dataset.pageType || "other";
	const debug = (() => {
		try {
			return localStorage.getItem("tr_debug") === "1";
		} catch {
			return false;
		}
	})();

	gtag("consent", "default", {
		analytics_storage: "denied",
		ad_storage: "denied",
		ad_user_data: "denied",
		ad_personalization: "denied",
		wait_for_update: 500,
	});
	gtag("consent", "update", { analytics_storage: "granted" });

	dl.push({ page_type: pageType });

	const event = (name, params, cb) => {
		let done = false;
		const finish = () => {
			if (!done) {
				done = true;
				cb && cb();
			}
		};
		const payload = Object.assign({ event: name, page_type: pageType }, params || {});
		if (cb) {
			payload.eventCallback = finish;
			payload.eventTimeout = 1500;
			setTimeout(finish, 1500);
		}
		dl.push(payload);
		if (debug) console.debug("[tracking]", name, params || {});
	};

	dl.push({ "gtm.start": Date.now(), event: "gtm.js" });
	const gtm = document.createElement("script");
	gtm.async = true;
	gtm.src = "https://www.googletagmanager.com/gtm.js?id=" + GTM_ID;
	document.head.appendChild(gtm);

	let tries = 0;
	const clarityTimer = setInterval(() => {
		if (typeof window.clarity === "function") {
			try {
				window.clarity("consentv2", { ad_Storage: "denied", analytics_Storage: "granted" });
			} catch {
			}
			clearInterval(clarityTimer);
		} else if (++tries > 40) clearInterval(clarityTimer);
	}, 500);

	const ctaInfo = (el) => {
		const href = el.getAttribute("href") || "";
		let type = el.dataset.ctaType || "link";
		if (/^https?:\/\/(wa\.me|api\.whatsapp\.com)\//i.test(href)) type = "whatsapp";
		else if (/^mailto:/i.test(href)) type = "email";
		return { location: el.dataset.cta, type };
	};
	document.addEventListener("click", (e) => {
		const el = e.target.closest("[data-cta]");
		if (!el) return;
		const { location, type } = ctaInfo(el);
		if (type === "whatsapp") event("whatsapp_click", { cta_location: location });
		else if (type === "email") event("email_click", { cta_location: location });
		else event("cta_click", { cta_location: location, cta_type: type });
	});

	const seen = new WeakSet();
	if ("IntersectionObserver" in window) {
		const io = new IntersectionObserver(
			(entries) => {
				entries.forEach((en) => {
					if (!en.isIntersecting || seen.has(en.target)) return;
					seen.add(en.target);
					io.unobserve(en.target);
					const { location, type } = ctaInfo(en.target);
					event("cta_view", { cta_location: location, cta_type: type });
				});
			},
			{ threshold: 0.6 }
		);
		document.querySelectorAll("[data-cta]").forEach((el) => io.observe(el));
	}

	const forms = new WeakMap();
	const state = (form) => {
		if (!forms.has(form)) forms.set(form, { started: false, last: "", focused: new Set(), completed: new Set(), abandoned: false });
		return forms.get(form);
	};
	const trackable = (el) => el.matches && el.matches("input, select, textarea") && el.name && !el.name.startsWith("_") && el.type !== "hidden" && el.type !== "submit";
	const formId = (form) => form.dataset.formId || form.id || "form";

	document.addEventListener("focusin", (e) => {
		const el = e.target;
		const form = el.closest && el.closest("form[data-form-id]");
		if (!form || !trackable(el)) return;
		const st = state(form);
		if (!st.started) {
			st.started = true;
			event("form_start", { form_id: formId(form) });
		}
		st.last = el.name;
		if (!st.focused.has(el.name)) {
			st.focused.add(el.name);
			event("form_field", { form_id: formId(form), field_name: el.name, field_action: "focus" });
		}
	});
	const markComplete = (form, el) => {
		const st = state(form);
		if (!el.value || st.completed.has(el.name)) return;
		st.completed.add(el.name);
		event("form_field", { form_id: formId(form), field_name: el.name, field_action: "complete" });
	};
	document.addEventListener("focusout", (e) => {
		const el = e.target;
		const form = el.closest && el.closest("form[data-form-id]");
		if (form && trackable(el) && el.checkValidity()) markComplete(form, el);
	});
	document.addEventListener("tr:field-error", (e) => {
		const form = e.target.closest && e.target.closest("form[data-form-id]");
		if (form) event("form_field", { form_id: formId(form), field_name: e.detail.name, field_action: "error" });
	});

	const abandonCheck = () => {
		document.querySelectorAll("form[data-form-id]").forEach((form) => {
			const st = state(form);
			if (st.started && !st.abandoned && form.dataset.submitted !== "1") {
				st.abandoned = true;
				event("form_abandon", { form_id: formId(form), last_field: st.last });
			}
		});
	};

	const formSubmitted = (form, cb) => {
		form.querySelectorAll("input, select, textarea").forEach((el) => trackable(el) && markComplete(form, el));
		event("audit_form_submit", { form_id: formId(form) }, cb);
	};

	if (body.dataset.trackView) event(body.dataset.trackView);

	const marks = [25, 50, 75, 100];
	const hit = new Set();
	let ticking = false;
	const onScroll = () => {
		if (ticking) return;
		ticking = true;
		requestAnimationFrame(() => {
			ticking = false;
			const doc = document.documentElement;
			const total = doc.scrollHeight - window.innerHeight;
			if (total <= 0) return;
			const pct = Math.min(100, ((window.scrollY || doc.scrollTop) / total) * 100);
			marks.forEach((m) => {
				if (pct >= m - (m === 100 ? 2 : 0) && !hit.has(m)) {
					hit.add(m);
					event("scroll_depth", { percent: m });
				}
			});
		});
	};
	addEventListener("scroll", onScroll, { passive: true });

	let lcp = 0;
	let cls = 0;
	try {
		new PerformanceObserver((l) => {
			const last = l.getEntries().pop();
			if (last) lcp = Math.round(last.startTime);
		}).observe({ type: "largest-contentful-paint", buffered: true });
		new PerformanceObserver((l) => {
			l.getEntries().forEach((x) => {
				if (!x.hadRecentInput) cls += x.value;
			});
		}).observe({ type: "layout-shift", buffered: true });
	} catch {
	}
	let timingSent = false;
	const sendTiming = () => {
		if (timingSent) return;
		const nav = performance.getEntriesByType("navigation")[0];
		if (!nav || !nav.loadEventEnd) return;
		timingSent = true;
		event("page_timing", {
			ttfb_ms: Math.round(nav.responseStart),
			load_ms: Math.round(nav.loadEventEnd),
			lcp_ms: lcp,
			cls_x1000: Math.round(cls * 1000),
		});
	};

	document.addEventListener("visibilitychange", () => {
		if (document.visibilityState === "hidden") {
			abandonCheck();
			sendTiming();
		}
	});
	addEventListener("pagehide", () => {
		abandonCheck();
		sendTiming();
	});

	window.TRTrack = { event, formSubmitted };
})();
