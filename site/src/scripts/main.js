(() => {
	"use strict";

	document.querySelectorAll(".js-year").forEach((el) => (el.textContent = new Date().getFullYear()));

	const form = document.querySelector("form[data-audit-form]");
	if (!form) return;

	const status = form.querySelector(".form__status");
	const submit = form.querySelector('[type="submit"]');
	const label = submit.textContent;

	const messages = {
		name: "Please tell me your name.",
		email: "Please enter an email address I can reply to, like name@example.com.",
		page_url: "Please paste the link to your page, like www.yourbusiness.com.",
	};

	const setError = (el, text) => {
		const out = form.querySelector("#" + el.id + "-error");
		if (out) out.textContent = text || "";
		if (text) el.setAttribute("aria-invalid", "true");
		else el.removeAttribute("aria-invalid");
	};

	const normaliseUrl = (v) => {
		v = v.trim();
		if (!v) return "";
		if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(v)) v = "https://" + v;
		try {
			const u = new URL(v);
			return u.hostname.includes(".") ? u.href : "";
		} catch {
			return "";
		}
	};

	const validate = () => {
		let first = null;
		["name", "email", "page_url"].forEach((n) => {
			const el = form.elements[n];
			let ok = el.value.trim() !== "";
			if (ok && n === "email") ok = el.checkValidity();
			if (ok && n === "page_url") ok = normaliseUrl(el.value) !== "";
			setError(el, ok ? "" : el.dataset.error || messages[n]);
			if (!ok) {
				first = first || el;
				el.dispatchEvent(new CustomEvent("tr:field-error", { bubbles: true, detail: { name: n } }));
			}
		});
		if (first) first.focus();
		return !first;
	};

	form.addEventListener("input", (e) => {
		if (e.target.getAttribute && e.target.getAttribute("aria-invalid")) setError(e.target, "");
	});

	const fail = () => {
		status.className = "form__status form__status--error";
		status.textContent = "That didn't send. Please try again, or message me on WhatsApp using the button below.";
		submit.removeAttribute("aria-busy");
		submit.textContent = label;
	};

	form.addEventListener("submit", async (e) => {
		e.preventDefault();
		status.textContent = "";
		status.className = "form__status";
		if (form.elements._gotcha && form.elements._gotcha.value) return;
		if (!validate()) return;

		const data = new FormData(form);
		data.set("page_url", normaliseUrl(form.elements.page_url.value));
		submit.setAttribute("aria-busy", "true");
		submit.textContent = "Sending…";

		try {
			const res = await fetch(form.action, { method: "POST", body: data, headers: { Accept: "application/json" } });
			if (!res.ok) throw new Error(String(res.status));
			form.dataset.submitted = "1";
			const go = () => location.assign(form.dataset.thanks || "thank-you.html");
			if (window.TRTrack) window.TRTrack.formSubmitted(form, go);
			else go();
		} catch {
			fail();
		}
	});
})();
