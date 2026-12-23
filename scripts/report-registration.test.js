const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const crypto = require("node:crypto");
const vm = require("node:vm");
const code = fs.readFileSync(require("node:path").join(__dirname, "report-downloads.gs"), "utf8");

function fixture({ quota = 10, mailFails = false, asyncDelivery = false } = {}) {
  const props = new Map([["REPORT_SHEET_ID", "approved-report-sheet"], ["REPORT_ASYNC_DELIVERY", asyncDelivery ? "YES" : "NO"]]);
  let rows = [];
  let mail = [];
  const sheet = {
    getLastRow: () => rows.length,
    appendRow: (row) => rows.push(Array.from(row)),
    getDataRange: () => ({ getValues: () => rows.map(row => row.slice()) }),
    getRange: (r, c, h, w) => ({
      getValues: () => Array.from({length:h}, (_,i) => Array.from({length:w}, (_,j) => rows[r-1+i]?.[c-1+j] ?? "")),
      setValue: (v) => { rows[r-1][c-1] = v; },
      setValues: (v) => { v.forEach((row, i) => row.forEach((value,j) => { if(!rows[r-1+i]) rows[r-1+i]=[]; rows[r-1+i][c-1+j] = value; })); }
    }),
    setFrozenRows() {}
  };
  const context = vm.createContext({
    SpreadsheetApp: { flush() {}, getActiveSpreadsheet: () => ({ getId: () => "approved-report-sheet", getSheetByName: () => sheet }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (key) => props.get(key), setProperty(key, value) { props.set(key, value); } }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    Utilities: { formatDate: () => "2026-12-16", getUuid: () => crypto.randomUUID(), DigestAlgorithm: { SHA_256: "SHA_256" }, computeDigest: (_, t) => crypto.createHash("sha256").update(t).digest(), base64EncodeWebSafe: b => b.toString("base64url") },
    MailApp: { getRemainingDailyQuota: () => quota, sendEmail: (msg) => { if(mailFails) throw new Error("mail"); mail.push(msg); } },
    ScriptApp: { getService: () => ({ getUrl: () => "https://script.example/exec" }) },
    ContentService: { MimeType: { TEXT: "text" }, createTextOutput: (value) => ({ value, setMimeType() { return this; } }) },
    HtmlService: { createHtmlOutput: (value) => ({ value }) }
  });
  vm.runInContext(code, context);
  const register = (consent = true, email = "person@example.test", overrides = {}) => JSON.parse(context.registerImpactReport_({ email, registration: "impact-report-2026-v2", firstName:"Test", lastName:"Reader", organization:"Test College", ...overrides, report: "2026 Annual Impact Report", newsletterConsent: consent, page: "/stories/" }).value);
  return { rows, mail, register, context };
}

test("registration stores explicit permission and sends report link with opt-in confirmation", () => {
  const f = fixture();
  assert.equal(f.register().registration, true);
  assert.equal(f.rows[1][3], "Yes");
  assert.equal(f.rows[1][8], "Pending email confirmation");
  assert.equal(f.mail.length, 1);
  assert.match(f.mail[0].body, /learn-and-lunch-2026-impact-report\.pdf/);
  const token = f.mail[0].body.match(/confirmToken=([a-f0-9]{64})/)[1];
  assert.notEqual(f.rows[1][7], token);
  assert.match(f.context.showNewsletterConfirmation_(token).value, /Confirm subscription/);
  assert.equal(f.rows[1][8], "Pending email confirmation");
  f.context.confirmNewsletter_(token);
  assert.equal(f.rows[1][8], "Confirmed – pending newsletter reconciliation");
  f.context.confirmNewsletter_(token);
  assert.equal(f.rows[1][8], "Confirmed – pending newsletter reconciliation");
});
test("report-only registrations never create newsletter consent", () => {
  const f = fixture();
  f.register(false);
  assert.equal(f.rows[1][3], "No");
  assert.equal(f.rows[1][8], "Not requested");
  assert.doesNotMatch(f.mail[0].body, /confirmToken=/);
});
test("recent duplicate registrations never resend mail", () => {
  const f = fixture();
  f.register();
  assert.equal(f.register(true, "PERSON@example.test").duplicate, true);
  assert.equal(f.rows.length, 2);
  assert.equal(f.mail.length, 1);
});
test("zero quota or failed email leaves a recorded registration for operator follow-up", () => {
  for (const options of [{ quota: 0 }, { mailFails: true }]) {
    const f = fixture(options);
    assert.equal(f.register().delivery, "queued");
    assert.equal(f.rows.length, 2);
    assert.equal(f.mail.length, 0);
  }
});
test("invalid address does not create rows or send email", () => {
  const f = fixture();
  assert.equal(f.register(true, "=invalid").ok, false);
  assert.equal(f.rows.length, 0);
  assert.equal(f.mail.length, 0);
});

test("new version stores all personal details and escapes formula-like input", () => {
  const f = fixture();
  assert.equal(f.register(true, "person@example.test", { organization:"=1+1" }).registrationVersion, 2);
  assert.deepEqual(f.rows[1].slice(10), ["Test", "Reader", "'=1+1"]);
});
test("version 2 rejects empty personal details", () => {
  const f = fixture();
  assert.equal(f.register(true, "person@example.test", { firstName:"   " }).ok, false);
  assert.equal(f.rows.length, 0);
});
test("existing registration headers migrate without modifying earlier rows, legacy clients remain supported", () => {
  const f = fixture();
  f.rows.push(Array.from(f.context.REGISTRATION_HEADERS).slice(0,10));
  assert.equal(f.register(false, "person@example.test", {registration:"impact-report-2026-v1",firstName:"",lastName:"",organization:""}).registrationVersion, 1);
  assert.equal(f.rows[0].length, 13);
  assert.equal(f.register(false).duplicate, true);
  assert.deepEqual(f.rows[1].slice(10), ["Test","Reader","Test College"]);
  assert.equal(f.mail.length, 1);
});

test("branded transactional email has clickable cover and report CTA, accessible fallback, conditional confirmation and escaped greeting", () => {
  const f = fixture();
  f.register(true, "person@example.test", { firstName: "<img src=x onerror=alert(1)>" });
  const mail = f.mail[0];
  assert.match(mail.htmlBody, /https:\/\/www\.learnandlunch\.org\/logo\.png/);
  assert.match(mail.htmlBody, /impact-report-2026-cover\.jpg/);
  assert.match(mail.htmlBody, /href="https:\/\/www\.learnandlunch\.org\/assets\/uploads\/learn-and-lunch-2026-impact-report\.pdf"/);
  assert.match(mail.htmlBody, /Confirm my subscription/);
  assert.match(mail.htmlBody, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.doesNotMatch(mail.htmlBody, /<img src=x/);
  assert.match(mail.body, /confirmToken=/);
  assert.equal(mail.replyTo, "info@learnandlunch.org");
  f.register(false, "other@example.test");
  assert.doesNotMatch(f.mail[1].htmlBody, /confirmToken=|Confirm my subscription/);
  assert.match(f.mail[1].htmlBody, /Read the Impact Report/);
});


test("fast registration stores consent before returning, then worker sends exactly once", () => {
  const f = fixture({ asyncDelivery: true });
  assert.equal(f.register().delivery, "queued");
  assert.equal(f.rows[1][6], "Auto queued");
  assert.equal(f.rows[1][8], "Pending email confirmation");
  assert.equal(f.mail.length, 0);
  f.context.deliverPendingReportEmails();
  assert.equal(f.rows[1][6], "Sent");
  assert.equal(f.mail.length, 1);
  assert.match(f.mail[0].htmlBody, /Confirm my subscription/);
  const token = f.mail[0].body.match(/confirmToken=([a-f0-9]{64})/)[1];
  f.context.confirmNewsletter_(token);
  assert.equal(f.rows[1][8], "Confirmed – pending newsletter reconciliation");
  f.context.deliverPendingReportEmails();
  assert.equal(f.mail.length, 1);
});

test("worker leaves quota-exhausted rows queued and never retries uncertain sends", () => {
  const noQuota = fixture({ asyncDelivery: true, quota: 0 });
  noQuota.register(false);
  noQuota.context.deliverPendingReportEmails();
  assert.equal(noQuota.rows[1][6], "Auto queued");
  const fail = fixture({ asyncDelivery: true, mailFails: true });
  fail.register(false);
  fail.context.deliverPendingReportEmails();
  assert.equal(fail.rows[1][6], "Delivery review required");
  fail.context.deliverPendingReportEmails();
  assert.equal(fail.rows[1][6], "Delivery review required");
});

test("report delivery includes all three social profiles in HTML and plain text", () => {
  const f = fixture();
  f.register(false);
  for (const url of ['https://www.linkedin.com/company/learn-n-lunch/', 'https://www.instagram.com/learnnlunch/', 'https://www.tiktok.com/@learn.n.lunch']) {
    assert.ok(f.mail[0].htmlBody.includes('href="'+url+'"'));
    assert.ok(f.mail[0].body.includes(url));
  }
});
