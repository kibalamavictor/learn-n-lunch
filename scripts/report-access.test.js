const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync(require("node:path").join(__dirname, "../js/report-download.js"), "utf8");

function fixture({ inline = false, accepted = true, networkError = false, existing = false, consent = false, registration = true, registrationVersion = 2 } = {}) {
  const events = () => ({
    listeners: {}, style: {}, hidden: false,
    addEventListener(name, callback) { this.listeners[name] = callback; },
    focus() {}, closest() { return null; },
    setAttribute() {}
  });
  const attrs = { "data-report-open": "", "data-report-title": "2026 Annual Impact Report", "data-report-pdf": "/assets/uploads/impact-report-2026.pdf" };
  if (inline) attrs["data-report-inline"] = "";
  const trigger = Object.assign(events(), {
    href: "https://www.learnandlunch.org/stories/impact-report-2026/",
    hasAttribute: (k) => Object.hasOwn(attrs, k),
    getAttribute: (k) => attrs[k] ?? null
  });
  const submitBtn = Object.assign(events(), { textContent: "Continue to report" });
  const nodes = new Map();
  for (const k of ["[data-dl-success]", "[data-dl-success-title]", "[data-dl-report]", "[data-dl-again]", "[data-dl-error]", "[data-dl-close]", "[data-dl-personal-details]", "[data-dl-organization]", "[data-dl-registration]", "[data-dl-legacy-heading]", "[data-dl-access-heading]"]) nodes.set(k, events());
  const fields = { firstName: { required: true }, lastName: {}, organization: {}, email: {}, newsletterConsent: {}, _gotcha: { value: "" } };
  const form = Object.assign(events(), {
    elements: fields, querySelectorAll: () => [], querySelector: (k) => k === "[type=submit]" ? submitBtn : nodes.get(k) || events(),
    checkValidity: () => true, reportValidity() {}, reset() {}
  });
  nodes.set("[data-dl-form]", form);
  const modal = Object.assign(events(), {
    querySelector: (k) => nodes.get(k),
    getAttribute: (k) => k === "data-submit-endpoint" ? "https://example.test/report" : null,
    showModal() { this.open = true; }, close() { this.open = false; }
  });
  const gate = events();
  const viewer = { firstChild: null, appendChild(n) { this.firstChild = n; } };
  const content = { content: { cloneNode: () => ({ pdf: true }) } };
  const storage = new Map();
  if (existing) storage.set("lnl-report-access-v2:/assets/uploads/impact-report-2026.pdf", "registered");
  let navigated = null;
  const requests = [];
  const pathname = inline ? "/stories/impact-report-2026/" : "/impact/";
  vm.runInNewContext(source, {
    URL,
    document: {
      getElementById: () => modal,
      querySelectorAll: () => [trigger],
      querySelector: (k) => ({ "[data-report-inline]": inline ? trigger : null, "[data-report-content]": content, "[data-report-viewer]": viewer, "[data-report-gate]": gate })[k] || null
    },
    FormData: class { get(k) { return k === "email" ? "test@example.test" : k === "newsletterConsent" && consent ? "yes" : ({firstName:"Test",lastName:"Reader",organization:"Test College"}[k] || ""); } },
    fetch: async (url, options) => {
      requests.push(JSON.parse(options.body));
      if (networkError) throw new Error("network");
      return { ok: true, json: async () => ({ ok: accepted, registration, registrationVersion }) };
    },
    window: { location: { href: "https://www.learnandlunch.org" + pathname, pathname, origin: "https://www.learnandlunch.org", assign: (url) => { navigated = url; } } },
    sessionStorage: { getItem: (k) => storage.get(k), setItem: (k, v) => storage.set(k, v) }
  });
  return { trigger, modal, fields, viewer, gate, requests, submit: () => form.listeners.submit({ preventDefault() {} }), click: () => trigger.listeners.click({ preventDefault() {} }), navigated: () => navigated, error: () => nodes.get("[data-dl-error]").textContent, storage };
}

test("Impact card requests all four fields and opens report after confirmed submission", async () => {
  const f = fixture();
  f.click();
  assert.equal(f.modal.open, true);
  assert.equal(f.fields.firstName.required, true);
  assert.equal(f.fields.lastName.required, true);
  assert.equal(f.fields.organization.required, true);
  assert.equal(f.navigated(), null);
  await f.submit();
  assert.equal(f.requests.length, 1);
  assert.equal(f.requests[0].email, "test@example.test");
  assert.equal(f.requests[0].firstName, "Test");
  assert.equal(f.requests[0].lastName, "Reader");
  assert.equal(f.requests[0].organization, "Test College");
  assert.equal(f.navigated(), "https://www.learnandlunch.org/assets/uploads/impact-report-2026.pdf");
  assert.equal(f.storage.get("lnl-report-access-v2:/assets/uploads/impact-report-2026.pdf"), "registered");
  assert.equal(f.requests[0].newsletterConsent, false);
});
test("Failed sheet confirmation does not unlock report", async () => {
  const f = fixture({ accepted: false });
  f.click();
  await f.submit();
  assert.equal(f.navigated(), null);
  assert.equal(f.storage.size, 0);
  assert.match(f.error(), /Something went wrong/);
});
test("Direct report visit prompts for details and then opens original PDF", async () => {
  const f = fixture({ inline: true });
  assert.equal(f.modal.open, true);
  assert.equal(f.viewer.firstChild, null);
  await f.submit();
  assert.equal(f.navigated(), "https://www.learnandlunch.org/assets/uploads/impact-report-2026.pdf");
  assert.equal(f.viewer.firstChild, null);
});
test("Confirmed session opens original PDF without another form or request", () => {
  const f = fixture({ inline: true, existing: true });
  assert.equal(f.navigated(), "https://www.learnandlunch.org/assets/uploads/impact-report-2026.pdf");
  assert.equal(f.requests.length, 0);
});
test("Network failure leaves viewer locked and allows retry", async () => {
  const f = fixture({ inline: true, networkError: true });
  await f.submit();
  assert.equal(f.navigated(), null);
  assert.equal(f.storage.size, 0);
  assert.match(f.error(), /Something went wrong/);
});

test("Newsletter permission is transmitted only after explicit selection", async () => {
  const f = fixture({ consent: true });
  f.click();
  await f.submit();
  assert.equal(f.requests[0].newsletterConsent, true);
  assert.equal(f.requests[0].registration, "impact-report-2026-v2");
});
test("Old endpoint response cannot pretend to record consent or registration", async () => {
  const f = fixture({ registration: false });
  f.click();
  await f.submit();
  assert.equal(f.navigated(), null);
  assert.match(f.error(), /Something went wrong/);
});

test("Version 1 endpoint cannot silently discard additional details", async () => {
  const f = fixture({ registrationVersion: 1 });
  f.click();
  await f.submit();
  assert.equal(f.navigated(), null);
  assert.match(f.error(), /Something went wrong/);
});
