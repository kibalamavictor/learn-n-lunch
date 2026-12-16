/**
 * LNL newsletter operations — private Apps Script (bound or standalone).
 * NEVER deploy as a web app. No sending or public endpoints.
 * See docs/newsletter/README.md before running.
 */
var LEGACY_HEADERS = ["email", "full_name", "institution", "source"];
var OPS_HEADERS = ["consent_status", "consent_evidence", "consent_recorded_at", "subscription_status", "sender_id", "sender_status", "last_sync_at", "import_prepared_at"];
var CAMPAIGN_HEADERS = ["issue_id", "subject", "preheader", "status", "provider_campaign_id", "approved_by", "approved_at", "sent_at", "audience_count", "delivered", "bounced", "unsubscribed"];
var LOG_HEADERS = ["timestamp", "operation", "count", "result"];
var EXPECTED_LEGACY_COUNT = 479;

function onOpen() {
  SpreadsheetApp.getUi().createMenu("LNL Newsletter")
    .addItem("1. Audit / set up workbook", "setupWorkbook")
    .addItem("2. Record confirmed legacy consent", "recordLegacyConsent")
    .addItem("3. Prepare one-time import", "prepareSenderImport")
    .addItem("4. Refresh from Sender", "syncSenderGroup")
    .addToUi();
}
function props_() { return PropertiesService.getScriptProperties(); }
function workbook_() {
  var id = props_().getProperty("NEWSLETTER_SHEET_ID");
  if (!id) throw new Error("Run setupWorkbook in the approved master workbook first.");
  return SpreadsheetApp.openById(id);
}
function locked_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try { return fn(); } finally { lock.releaseLock(); }
}
function email_(value) {
  var s = String(value || "").trim().toLowerCase();
  return /^[a-z0-9][a-z0-9.!#$%&'*+/=?^_`{|}~-]*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(s) && s.length <= 254 ? s : "";
}
function readMaster_(book, requireOps) {
  var sheet = book.getSheetByName("Subscribers");
  if (!sheet || sheet.getLastRow() < 1) throw new Error("Missing Subscribers tab.");
  var values = sheet.getDataRange().getValues();
  var headers = values[0].map(function(v) { return String(v).trim().toLowerCase(); });
  var map = Object.create(null);
  headers.forEach(function(h, i) {
    if (!h || Object.prototype.hasOwnProperty.call(map, h)) throw new Error("Blank or duplicate header; inspect workbook.");
    map[h] = i;
  });
  LEGACY_HEADERS.concat(requireOps ? OPS_HEADERS : []).forEach(function(h) {
    if (!Object.prototype.hasOwnProperty.call(map, h)) throw new Error("Missing header: " + h);
  });
  var seen = new Set(), rows = [];
  var invalid = 0, duplicates = 0;
  values.slice(1).forEach(function(row, i) {
    if (row.every(function(v) { return v === ""; })) return;
    var email = email_(row[map.email]);
    if (!email) { invalid++; return; }
    if (seen.has(email)) { duplicates++; return; }
    seen.add(email);
    rows.push({ num: i + 2, email: email, row: row });
  });
  return { sheet: sheet, map: map, headers: headers, rows: rows, invalid: invalid, duplicates: duplicates };
}
function assertClean_(master) {
  if (master.invalid || master.duplicates) throw new Error("Resolve invalid rows (" + master.invalid + ") and duplicate emails (" + master.duplicates + ") first. No contact changes made.");
}
function ensureTab_(book, name, headers) {
  var sheet = book.getSheetByName(name);
  if (!sheet) sheet = book.insertSheet(name);
  if (!sheet.getLastRow()) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
  } else if (JSON.stringify(sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0]) !== JSON.stringify(headers)) {
    throw new Error("Unexpected headers on " + name + "; not overwritten.");
  }
  return sheet;
}
function log_(book, op, count, result) {
  ensureTab_(book, "Newsletter Sync Log", LOG_HEADERS).appendRow([new Date(), op, count, result]);
}
function setupWorkbook() {
  return locked_(function() {
    var book = SpreadsheetApp.getActiveSpreadsheet();
    // Standalone fallback: operator sets the exact private workbook ID in Script Properties.
    // Verify the configured target and header schema before making any changes.
    if (!book) book = workbook_();
    var master = readMaster_(book, false);
    assertClean_(master);
    var prior = props_().getProperty("NEWSLETTER_SHEET_ID");
    if (prior && prior !== book.getId()) throw new Error("Script is already bound to another workbook.");
    var missing = OPS_HEADERS.filter(function(h) { return master.headers.indexOf(h) === -1; });
    // Append only. Never rename or replace an existing column or contact.
    if (missing.length) master.sheet.getRange(1, master.headers.length + 1, 1, missing.length).setValues([missing]);
    ensureTab_(book, "Newsletter Campaigns", CAMPAIGN_HEADERS);
    ensureTab_(book, "Newsletter Sync Log", LOG_HEADERS);
    props_().setProperty("NEWSLETTER_SHEET_ID", book.getId());
    log_(book, "setup", master.rows.length, "Original contact columns preserved");
    console.log("Valid unique contacts: " + master.rows.length + "; expected legacy count: " + EXPECTED_LEGACY_COUNT);
  });
}
function field_(master, entry, key) { return String(entry.row[master.map[key]] || "").trim(); }
function batchPut_(master, updates) {
  var byColumn = {};
  updates.forEach(function(update) {
    Object.keys(update[1]).forEach(function(key) {
      if (OPS_HEADERS.indexOf(key) === -1) throw new Error("Protected master field.");
      if (!byColumn[key]) byColumn[key] = [];
      byColumn[key].push([update[0].num, update[1][key]]);
    });
  });
  Object.keys(byColumn).forEach(function(key) {
    var range = master.sheet.getRange(2, master.map[key]+1, master.sheet.getLastRow()-1, 1);
    var values = range.getValues();
    byColumn[key].forEach(function(pair) { values[pair[0]-2][0] = pair[1]; });
    range.setValues(values);
  });
}
function recordLegacyConsent() {
  if (SpreadsheetApp.getActiveSpreadsheet()) {
    var ui = SpreadsheetApp.getUi();
    if (ui.alert("Confirm the original 479 contacts", "Only continue after reviewing the exact original list and confirming explicit recurring newsletter consent for every record. This does not invent historic signup dates or reactivate anyone.", ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  } else if (props_().getProperty("CONFIRM_LEGACY_CONSENT") !== "YES") {
    throw new Error("For a standalone project, review the original list and set CONFIRM_LEGACY_CONSENT=YES in private Script Properties before running.");
  }
  return locked_(function() {
    var book = workbook_(), master = readMaster_(book, true);
    assertClean_(master);
    if (props_().getProperty("LEGACY_CONSENT_RECORDED")) throw new Error("Legacy consent has already been recorded.");
    if (master.rows.length !== EXPECTED_LEGACY_COUNT) throw new Error("Expected exactly 479 unique records. Do not approve a changed list.");
    // Fail closed if any contact has already been processed.
    if (master.rows.some(function(e) { return OPS_HEADERS.some(function(h) { return field_(master, e, h); }); })) throw new Error("Operational fields already populated; review manually, do not overwrite.");
    var now = new Date();
    batchPut_(master,master.rows.map(function(e) { return [e,{consent_status: "confirmed", consent_evidence: "Owner confirmed explicit recurring newsletter consent; legacy list", consent_recorded_at: now, subscription_status: "eligible"}]; }));
    props_().setProperty("LEGACY_CONSENT_RECORDED", now.toISOString());
    props_().deleteProperty("CONFIRM_LEGACY_CONSENT");
    log_(book, "legacy consent recorded", master.rows.length, "Owner confirmed; recording date only");
  });
}
function prepareSenderImport() {
  return locked_(function() {
    var book = workbook_(), master = readMaster_(book, true);
    assertClean_(master);
    if (!props_().getProperty("LEGACY_CONSENT_RECORDED")) throw new Error("Review and record legacy consent first.");
    if (book.getSheetByName("Sender Import")) throw new Error("Import tab already exists. Do not regenerate or re-import it; reconcile in Sender first.");
    var eligible = master.rows.filter(function(e) {
      return field_(master,e,"consent_status") === "confirmed" &&
        field_(master,e,"subscription_status") === "eligible" &&
        !field_(master,e,"sender_id") && !field_(master,e,"sender_status") && !field_(master,e,"import_prepared_at");
    });
    if (!eligible.length) throw new Error("No eligible unprocessed contacts.");
    var tab = ensureTab_(book, "Sender Import", ["email"]);
    tab.getRange(2, 1, eligible.length, 1).setValues(eligible.map(function(e) { return [e.email]; }));
    var now = new Date();
    batchPut_(master,eligible.map(function(e) { return [e,{import_prepared_at:now}]; }));
    log_(book, "one-time import prepared", eligible.length, "Email only; review and import manually; no sending");
  });
}
function getSenderGroup_() {
  var token = props_().getProperty("SENDER_API_TOKEN"), group = props_().getProperty("SENDER_GROUP_ID");
  if (!token || !group || !/^[a-zA-Z0-9_-]+$/.test(group)) throw new Error("Set Sender token and dedicated group ID in Script Properties.");
  var base = "https://api.sender.net/v2/groups/" + encodeURIComponent(group) + "/subscribers";
  var all = [], seen = new Set(), ids = new Set();
  for (var page = 1; page <= 100; page++) {
    var res = UrlFetchApp.fetch(base + "?page=" + page + "&limit=100", {method:"get", headers:{Authorization:"Bearer " + token, Accept:"application/json"}, muteHttpExceptions:true, followRedirects:false});
    if (res.getResponseCode() !== 200) throw new Error("Sender request failed (HTTP " + res.getResponseCode() + "); no changes applied.");
    var payload = JSON.parse(res.getContentText());
    if (!Array.isArray(payload.data)) throw new Error("Unexpected Sender response; no changes applied.");
    payload.data.forEach(function(s) {
      var email = email_(s.email), id = String(s.id || ""), status = s.status && s.status.email;
      if (!email || !/^[a-zA-Z0-9_-]+$/.test(id) || !/^[a-zA-Z0-9_-]+$/.test(String(status || "")) || seen.has(email) || ids.has(id)) throw new Error("Unexpected or duplicated Sender record; no changes applied.");
      seen.add(email); ids.add(id); all.push({email:email,id:id,status:String(status).toLowerCase()});
    });
    var meta = payload.meta;
    if (!meta || !Number.isInteger(meta.last_page) || !Number.isInteger(meta.total) ||
        meta.current_page !== page || meta.last_page < page || meta.total < all.length) {
      throw new Error("Unverified pagination; no changes applied.");
    }
    if (page === meta.last_page) {
      if (meta.total !== all.length) throw new Error("Incomplete Sender response.");
      return all;
    }
    if (!payload.data.length) throw new Error("Empty intermediate page.");
  }
  throw new Error("Pagination limit reached.");
}
// Suppression is sticky. A provider record becoming active after any local
// suppression is a conflict requiring human review, not new consent.
function nextSubscriptionStatus_(old, consent, providerStatus, sameProviderId) {
  if (old === "suppressed") return "suppressed";
  if (providerStatus !== "active") return "suppressed";
  if (!sameProviderId || consent !== "confirmed") return "review";
  return ["eligible", "active"].indexOf(old) !== -1 ? "active" : "review";
}
function syncSenderGroup() {
  return locked_(function() {
    var book = workbook_(), master = readMaster_(book, true);
    assertClean_(master);
    var provider = getSenderGroup_(), index = new Map(provider.map(function(s) { return [s.email,s]; }));
    var allowNew = props_().getProperty("SENDER_DOI_GROUP_VERIFIED") === "YES";
    var now = new Date();
    var found = 0, missing = 0, added = 0, review = 0, writes = [];
    master.rows.forEach(function(e) {
      var s = index.get(e.email), old = field_(master,e,"subscription_status");
      if (!s) {
        if (field_(master,e,"sender_id")) { missing++; if (old === "active") writes.push([e,{subscription_status:"review",last_sync_at:now}]); }
        return;
      }
      index.delete(e.email); found++;
      var priorId = field_(master,e,"sender_id");
      var next = nextSubscriptionStatus_(old, field_(master,e,"consent_status"), s.status, !priorId || priorId === s.id);
      if (s.status === "active" && next !== "active") review++;
      // A changed provider ID may indicate deletion/recreation; preserve original ID for investigation.
      writes.push([e,{sender_id:priorId || s.id,sender_status:s.status,subscription_status:next,last_sync_at:now}]);
    });
    var additions = [];
    index.forEach(function(s) {
      if (!allowNew) { review++; return; }
      var row = new Array(master.headers.length).fill("");
      // Retain a local hold for unknown non-active records rather than forgetting
      // prior suppression. If the provider later reports active, review manually.
      var isActive = s.status === "active";
      if (!isActive) review++;
      var fields = {email:s.email,source:"Sender verified signup group",consent_status:isActive?"confirmed":"review",consent_evidence:isActive?"Dedicated double opt-in group (operator verified)":"Non-active provider record; no consent inferred",consent_recorded_at:isActive?now:"",subscription_status:isActive?"active":"suppressed",sender_id:s.id,sender_status:s.status,last_sync_at:now};
      Object.keys(fields).forEach(function(h) { row[master.map[h]] = fields[h]; });
      additions.push(row);
    });
    batchPut_(master,writes);
    if (additions.length) { master.sheet.getRange(master.sheet.getLastRow()+1,1,additions.length,master.headers.length).setValues(additions); added=additions.length; }
    log_(book,"Sender refresh",provider.length,"Matched "+found+"; added "+added+"; missing "+missing+"; unmatched review "+review);
  });
}
