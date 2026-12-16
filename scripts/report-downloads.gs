/**
 * Impact page — report download leads
 *
 * Records everyone who downloads the Strategic Framework or Impact Report.
 * Creates two tabs:
 *   Downloads  one row per download (first-time form fills and returning visitors)
 *   Summary    live counts by report and organisation
 *
 * Setup (once), signed into the Learn n'lunch Google account:
 * 1. Create a new Google Sheet, e.g. "Report downloads"
 * 2. Extensions → Apps Script
 * 3. Delete any default code and paste this entire file
 * 4. Save, then Run → setupWorkbook (Authorize when Google asks)
 * 5. Deploy → New deployment → Type: Web app
 *      Execute as: Me
 *      Who has access: Anyone
 * 6. Copy the web app URL into content/pages/impact.md as downloadForm.submitEndpoint
 *    (or paste it in the CMS: Impact → Download Form → Google Sheet Web App URL)
 * 7. Rebuild the site
 */

var DOWNLOADS_TAB = "Downloads";
var SUMMARY_TAB = "Summary";
var TIMEZONE = "Africa/Nairobi";

var HEADERS = [
  "Submitted",
  "Report",
  "First name",
  "Last name",
  "College / organisation",
  "Email",
  "Returning visitor",
  "Page"
];

function doGet(e) {
  if (e && e.parameter && e.parameter.confirmToken) return showNewsletterConfirmation_(e.parameter.confirmToken);
  setupWorkbook();
  return jsonOutput({ ok: true, message: "Report downloads endpoint is live." });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);

  try {
    setupWorkbook();
    if (e && e.parameter && e.parameter.confirmToken) return confirmNewsletter_(e.parameter.confirmToken);

    if (!e || !e.postData || !e.postData.contents) {
      return jsonOutput({ ok: false, error: "Empty body" });
    }

    var data = JSON.parse(e.postData.contents);
    if (data._gotcha) {
      return jsonOutput({ ok: true, ignored: true });
    }

    if (data.registration === "impact-report-2026-v1" || data.registration === "impact-report-2026-v2") return registerImpactReport_(data);

    var sheet = reportWorkbook_().getSheetByName(DOWNLOADS_TAB);
    if (isRecentDuplicate(sheet, data)) {
      return jsonOutput({ ok: true, duplicate: true });
    }

    sheet.appendRow([
      Utilities.formatDate(new Date(), TIMEZONE, "yyyy-MM-dd HH:mm"),
      String(data.report || ""),
      String(data.firstName || ""),
      String(data.lastName || ""),
      String(data.organization || ""),
      String(data.email || ""),
      String(data.returning || "No"),
      String(data.page || "")
    ]);

    return jsonOutput({ ok: true });
  } catch (error) {
    return jsonOutput({ ok: false, error: "Registration could not be recorded." });
  } finally {
    lock.releaseLock();
  }
}

function normalizeValue(value) {
  return String(value || "").replace(/^\s+|\s+$/g, "").toLowerCase();
}

function isRecentDuplicate(sheet, data) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return false;

  var email = normalizeValue(data.email);
  var report = normalizeValue(data.report);
  if (!email) return false;

  var lookback = Math.min(40, lastRow - 1);
  var values = sheet.getRange(lastRow - lookback + 1, 1, lookback, 6).getValues();
  var cutoff = new Date().getTime() - 10 * 60 * 1000;

  for (var i = 0; i < values.length; i++) {
    var submitted = values[i][0] instanceof Date ? values[i][0] : new Date(String(values[i][0]).replace(" ", "T"));
    if (isNaN(submitted.getTime()) || submitted.getTime() < cutoff) continue;
    if (normalizeValue(values[i][5]) === email && normalizeValue(values[i][1]) === report) return true;
  }

  return false;
}

function reportWorkbook_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty("REPORT_SHEET_ID");
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) {
    if (id && id !== active.getId()) throw new Error("Report workbook mismatch.");
    if (!id) props.setProperty("REPORT_SHEET_ID", active.getId());
    return active;
  }
  if (!id) throw new Error("Run setupWorkbook in the bound report-download workbook before deployment.");
  return SpreadsheetApp.openById(id);
}

function setupWorkbook() {
  var spreadsheet = reportWorkbook_();
  var downloads = spreadsheet.getSheetByName(DOWNLOADS_TAB) || spreadsheet.insertSheet(DOWNLOADS_TAB);

  var existing = downloads.getRange(1, 1, 1, HEADERS.length).getValues()[0];
  if (existing.join("") !== HEADERS.join("")) {
    downloads.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
  }
  downloads.setFrozenRows(1);
  downloads.getRange(1, 1, 1, HEADERS.length).setFontWeight("bold").setBackground("#7be4d3");
  downloads.setColumnWidth(1, 140);
  downloads.setColumnWidth(2, 200);
  downloads.setColumnWidth(5, 220);
  downloads.setColumnWidth(6, 220);
  if (!downloads.getFilter()) {
    downloads.getRange(1, 1, Math.max(downloads.getLastRow(), 2), HEADERS.length).createFilter();
  }

  ensureSummary(spreadsheet);
  ensureRegistrationSheet_();
}

function ensureSummary(spreadsheet) {
  var sheet = spreadsheet.getSheetByName(SUMMARY_TAB);
  if (sheet && sheet.getRange("A1").getValue() === "Report downloads") return;
  if (!sheet) sheet = spreadsheet.insertSheet(SUMMARY_TAB);

  sheet.clear();
  sheet.getRange("A1").setValue("Report downloads").setFontWeight("bold").setFontSize(18);

  sheet.getRange("A3:B6").setValues([
    ["Metric", "Count"],
    ["Total downloads", "=COUNTA(Downloads!B2:B)"],
    ["Unique people", '=IFERROR(COUNTUNIQUE(FILTER(LOWER(Downloads!F2:F),Downloads!F2:F<>"")),0)'],
    ["First-time form fills", '=COUNTIF(Downloads!G2:G,"No")']
  ]);
  sheet.getRange("A3:B3").setFontWeight("bold").setBackground("#7be4d3");

  sheet.getRange("A9").setValue("By report").setFontWeight("bold");
  sheet.getRange("A10").setFormula(
    '=IFERROR(QUERY(Downloads!B2:B,"select Col1, count(Col1) where Col1 is not null and Col1 <> \'\' group by Col1 order by count(Col1) desc label Col1 \'Report\', count(Col1) \'Downloads\'",0),"No downloads yet")'
  );

  sheet.getRange("D9").setValue("By organisation").setFontWeight("bold");
  sheet.getRange("D10").setFormula(
    '=IFERROR(QUERY(Downloads!E2:E,"select Col1, count(Col1) where Col1 is not null and Col1 <> \'\' group by Col1 order by count(Col1) desc label Col1 \'Organisation\', count(Col1) \'Downloads\'",0),"No downloads yet")'
  );

  sheet.setColumnWidth(1, 220);
  sheet.setColumnWidth(4, 240);
}

function jsonOutput(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(ContentService.MimeType.TEXT);
}

// Report registration is separate from the private newsletter master.
// A confirmed opt-in is queued for reconciliation, never automatically reactivated.
var REGISTRATION_TAB = "Report Registrations";
var REPORT_TITLE_2026 = "2026 Annual Impact Report";
var REPORT_URL_2026 = "https://www.learnandlunch.org/assets/uploads/impact-report-2026.pdf";
var REGISTRATION_HEADERS = ["Submitted", "Email", "Report", "Newsletter opt-in", "Consent wording", "Source", "Delivery status", "Confirmation hash", "Newsletter status", "Confirmed at", "First name", "Last name", "College / organisation"];
var CONSENT_TEXT = "Also subscribe me to The Campus Update, Learn And Lunch's newsletter. I can unsubscribe at any time.";
var REPORT_MAIL_DAILY_CAP = 80;

function ensureRegistrationSheet_() {
  var book = reportWorkbook_();
  var sheet = book.getSheetByName(REGISTRATION_TAB) || book.insertSheet(REGISTRATION_TAB);
  if (!sheet.getLastRow()) {
    sheet.getRange(1, 1, 1, REGISTRATION_HEADERS.length).setValues([REGISTRATION_HEADERS]);
    sheet.setFrozenRows(1);
  } else {
    var existing = sheet.getRange(1, 1, 1, REGISTRATION_HEADERS.length).getValues()[0];
    if (JSON.stringify(existing.slice(0, 10)) !== JSON.stringify(REGISTRATION_HEADERS.slice(0, 10))) {
      throw new Error("Unexpected report registration columns.");
    }
    if (existing.slice(10).every(function(value) { return value === ""; })) {
      sheet.getRange(1, 11, 1, 3).setValues([REGISTRATION_HEADERS.slice(10)]);
    } else if (JSON.stringify(existing.slice(10)) !== JSON.stringify(REGISTRATION_HEADERS.slice(10))) {
      throw new Error("Unexpected report registration detail columns.");
    }
  }
  return sheet;
}

function registrationEmail_(value) {
  var email = normalizeValue(value);
  return email.length <= 254 && /^[a-z0-9][a-z0-9.!#$%&'*+/=?^_`{|}~-]*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(email) ? email : "";
}

function confirmationHash_(token) {
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token));
}

function registrationDetail_(value) {
  if (typeof value !== "string") return "";
  var detail = value.trim();
  if (!detail || detail.length > 160 || /[\x00-\x1f\x7f]/.test(detail)) return "";
  // Force potentially formula-like input to be stored as literal text.
  return /^[=+@-]/.test(detail) ? "'" + detail : detail;
}

function registerImpactReport_(data) {
  var email = registrationEmail_(data.email);
  if (!email || data.report !== REPORT_TITLE_2026 || typeof data.newsletterConsent !== "boolean") {
    return jsonOutput({ ok: false, error: "Invalid registration." });
  }
  var version = data.registration === "impact-report-2026-v2" ? 2 : 1;
  var details = [registrationDetail_(data.firstName), registrationDetail_(data.lastName), registrationDetail_(data.organization)];
  if (version === 2 && details.some(function(value) { return !value; })) return jsonOutput({ ok: false, error: "All registration fields are required." });
  var sheet = ensureRegistrationSheet_();
  var optIn = data.newsletterConsent === true;
  var now = new Date();
  var values = sheet.getDataRange().getValues().slice(1);
  var cutoff = now.getTime() - 24 * 60 * 60 * 1000;
  var recent = values.filter(function(row) { return new Date(row[0]).getTime() >= cutoff; });
  // Deduplicate repeat requests without changing previous consent, or sending another email.
  var prior = recent.filter(function(row) { return normalizeValue(row[1]) === email && row[3] === (optIn ? "Yes" : "No"); });
  if (prior.length) {
    if (version === 2 && prior[0].slice(10, 13).every(function(value) { return !value; })) {
      sheet.getRange(values.indexOf(prior[0]) + 2, 11, 1, 3).setValues([details]);
    }
    return jsonOutput({ ok: true, registration: true, registrationVersion: version, duplicate: true });
  }
  var token = optIn ? (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, "") : "";
  var source = ["/impact/", "/stories/", "/stories/impact-report-2026/"].indexOf(data.page) >= 0 ? data.page : "Website";
  sheet.appendRow([now, email, REPORT_TITLE_2026, optIn ? "Yes" : "No", optIn ? CONSENT_TEXT : "", source, "Queued", token ? confirmationHash_(token) : "", optIn ? "Pending email confirmation" : "Not requested", ""].concat(details));
  var row = sheet.getLastRow();

  // Record all genuine registrations even if mail quota is exhausted; the copy opens immediately.
  // The operator can deliver queued copies separately, never bulk-subscribe unconfirmed addresses.
  try {
    if (recent.length >= REPORT_MAIL_DAILY_CAP || MailApp.getRemainingDailyQuota() < 1) {
      return jsonOutput({ ok: true, registration: true, registrationVersion: version, delivery: "queued" });
    }
    var copy = "Thank you for your interest in Learn And Lunch.\n\nRead or download our 2026 Annual Impact Report here:\n" + REPORT_URL_2026;
    if (optIn) {
      copy += "\n\nYou also requested The Campus Update newsletter. Confirm your email address here:\n" + ScriptApp.getService().getUrl() + "?confirmToken=" + encodeURIComponent(token) + "\n\nIf you did not request this subscription, simply ignore the confirmation.";
    }
    copy += "\n\nLearn And Lunch\ninfo@learnandlunch.org";
    MailApp.sendEmail({ to: email, subject: "Your Learn And Lunch 2026 Impact Report", body: copy, name: "Learn And Lunch", replyTo: "info@learnandlunch.org" });
    sheet.getRange(row, 7).setValue("Sent");
    return jsonOutput({ ok: true, registration: true, registrationVersion: version, delivery: "sent" });
  } catch (error) {
    sheet.getRange(row, 7).setValue("Delivery review required");
    return jsonOutput({ ok: true, registration: true, registrationVersion: version, delivery: "queued" });
  }
}

// GET only displays a confirmation button; a scanner opening a link cannot subscribe someone.
function showNewsletterConfirmation_(token) {
  if (!/^[a-f0-9]{64}$/i.test(String(token || ""))) return ContentService.createTextOutput("Invalid confirmation link.");
  var url = ScriptApp.getService().getUrl();
  return HtmlService.createHtmlOutput('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Confirm newsletter subscription</title></head><body style="font-family:Arial,sans-serif;max-width:520px;margin:40px auto;padding:20px;"><h1>Confirm your subscription</h1><p>Confirm that you want to receive The Campus Update. You can unsubscribe at any time.</p><form method="post" target="_top" action="' + url + '"><input type="hidden" name="confirmToken" value="' + token + '"><button type="submit">Confirm subscription</button></form></body></html>');
}

function confirmNewsletter_(token) {
  if (!/^[a-f0-9]{64}$/i.test(String(token || ""))) return ContentService.createTextOutput("Invalid confirmation link.");
  var sheet = ensureRegistrationSheet_();
  var values = sheet.getDataRange().getValues();
  var hash = confirmationHash_(token);
  for (var i = 1; i < values.length; i++) {
    var row = values[i];
    if (row[7] !== hash || row[3] !== "Yes") continue;
    if (row[8] !== "Pending email confirmation") return ContentService.createTextOutput("This link has already been processed.");
    if (Date.now() - new Date(row[0]).getTime() > 7 * 24 * 60 * 60 * 1000) return ContentService.createTextOutput("This confirmation link has expired. Please request a fresh copy.");
    sheet.getRange(i + 1, 9, 1, 2).setValues([["Confirmed – pending newsletter reconciliation", new Date()]]);
    return ContentService.createTextOutput("Thank you. Your newsletter request has been confirmed and will be processed after our subscription checks.");
  }
  return ContentService.createTextOutput("Invalid or expired confirmation link.");
}
