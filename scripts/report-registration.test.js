const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const crypto = require("node:crypto");
const vm = require("node:vm");
const code = fs.readFileSync(require("node:path").join(__dirname, "report-downloads.gs"), "utf8");

function fixture({ quota = 10, mailFails = false } = {}) {
  let rows = [];
  let mail = [];
  const sheet = {
    getLastRow: () => rows.length,
    appendRow: (row) => rows.push(Array.from(row)),
    getDataRange: () => ({ getValues: () => rows.map(row => row.slice()) }),
    getRange: (r, c, h, w) => ({
      getValues: () => rows.slice(r - 1, r - 1 + h).map(row => row.slice(c - 1, c - 1 + w)),
      setValue: (v) => { rows[r-1][c-1] = v; },
      setValues: (v) => { v.forEach((row, i) => row.forEach((value,j) => { if(!rows[r-1+i]) rows[r-1+i]=[]; rows[r-1+i][c-1+j] = value; })); }
    }),
    setFrozenRows() {}
  };
  const context = vm.createContext({
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getId: () => "approved-report-sheet", getSheetByName: () => sheet }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => "approved-report-sheet", setProperty() {} }) },
    Utilities: { getUuid: () => crypto.randomUUID(), DigestAlgorithm: { SHA_256: "SHA_256" }, computeDigest: (_, t) => crypto.createHash("sha256").update(t).digest(), base64EncodeWebSafe: b => b.toString("base64url") },
    MailApp: { getRemainingDailyQuota: () => quota, sendEmail: (msg) => { if(mailFails) throw new Error("mail"); mail.push(msg); } },
    ScriptApp: { getService: () => ({ getUrl: () => "https://script.example/exec" }) },
    ContentService: { MimeType: { TEXT: "text" }, createTextOutput: (value) => ({ value, setMimeType() { return this; } }) },
    HtmlService: { createHtmlOutput: (value) => ({ value }) }
  });
  vm.runInContext(code, context);
  const register = (consent = true, email = "person@example.test") => JSON.parse(context.registerImpactReport_({ email, report: "2026 Annual Impact Report", newsletterConsent: consent, page: "/stories/" }).value);
  return { rows, mail, register, context };
}

test("registration stores explicit permission and sends report link with opt-in confirmation", () => {
  const f = fixture();
  assert.equal(f.register().registration, true);
  assert.equal(f.rows[1][3], "Yes");
  assert.equal(f.rows[1][8], "Pending email confirmation");
  assert.equal(f.mail.length, 1);
  assert.match(f.mail[0].body, /impact-report-2026.pdf/);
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
