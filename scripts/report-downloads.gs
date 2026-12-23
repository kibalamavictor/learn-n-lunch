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
    if (e && e.parameter && e.parameter.confirmToken) return confirmNewsletter_(e.parameter.confirmToken);

    if (!e || !e.postData || !e.postData.contents) {
      return jsonOutput({ ok: false, error: "Empty body" });
    }

    var data = JSON.parse(e.postData.contents);
    if (data._gotcha) {
      return jsonOutput({ ok: true, ignored: true });
    }

    if (data.registration === "impact-report-2026-v1" || data.registration === "impact-report-2026-v2") return registerImpactReport_(data);

    setupWorkbook(); // Legacy download path only.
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
var REPORT_URL_2026 = "https://www.learnandlunch.org/assets/uploads/learn-and-lunch-2026-impact-report.pdf";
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
  var asyncDelivery = PropertiesService.getScriptProperties().getProperty("REPORT_ASYNC_DELIVERY") === "YES";
  var token = optIn && !asyncDelivery ? (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, "") : "";
  var source = ["/impact/", "/stories/", "/stories/impact-report-2026/"].indexOf(data.page) >= 0 ? data.page : "Website";
  sheet.appendRow([now, email, REPORT_TITLE_2026, optIn ? "Yes" : "No", optIn ? CONSENT_TEXT : "", source, asyncDelivery ? "Auto queued" : "Queued", token ? confirmationHash_(token) : "", optIn ? "Pending email confirmation" : "Not requested", ""].concat(details));
  var row = sheet.getLastRow();
  if (asyncDelivery) {
    SpreadsheetApp.flush();
    return jsonOutput({ ok: true, registration: true, registrationVersion: version, delivery: "queued" });
  }

  // Record all genuine registrations even if mail quota is exhausted; the copy opens immediately.
  // The operator can deliver queued copies separately, never bulk-subscribe unconfirmed addresses.
  try {
    if (recent.length >= REPORT_MAIL_DAILY_CAP || MailApp.getRemainingDailyQuota() < 1) {
      return jsonOutput({ ok: true, registration: true, registrationVersion: version, delivery: "queued" });
    }
    var confirmationUrl = optIn ? ScriptApp.getService().getUrl() + "?confirmToken=" + encodeURIComponent(token) : "";
    var copy = reportMailContent_(details[0], confirmationUrl);
    MailApp.sendEmail({ to: email, subject: "Your Learn And Lunch 2026 Impact Report is here", body: copy.body, htmlBody: copy.htmlBody, name: "Learn And Lunch", replyTo: "info@learnandlunch.org" });
    sheet.getRange(row, 7).setValue("Sent");
    return jsonOutput({ ok: true, registration: true, registrationVersion: version, delivery: "sent" });
  } catch (error) {
    sheet.getRange(row, 7).setValue("Delivery review required");
    return jsonOutput({ ok: true, registration: true, registrationVersion: version, delivery: "queued" });
  }
}

// Enable only after the owner installs the recurring delivery trigger.
// This worker touches only new Auto queued registrations, not legacy or uncertain sends.
var REPORT_CONFIRM_ENDPOINT = "https://script.google.com/macros/s/AKfycbw2gX7LQnBztXSgfu6q_5w0de-eNLDTxHCSBoErjvzfL0LNC_puW91dA50rVxI9Ps50/exec";

function deliverPendingReportEmails() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty("REPORT_ASYNC_DELIVERY") !== "YES") return;
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(100)) return;
  var claimed = [], sheet;
  try {
    sheet = ensureRegistrationSheet_();
    var rows = sheet.getDataRange().getValues();
    var day = Utilities.formatDate(new Date(), TIMEZONE, "yyyy-MM-dd");
    var countKey = "REPORT_DELIVERY_COUNT_" + day;
    var count = Number(props.getProperty(countKey) || 0);
    var limit = Math.min(5, REPORT_MAIL_DAILY_CAP - count, MailApp.getRemainingDailyQuota());
    if (limit < 1) return;
    for (var i = 1; i < rows.length && claimed.length < limit; i++) {
      var row = rows[i];
      if (row[6] !== "Auto queued") continue;
      if (Date.now() - new Date(row[0]).getTime() > 7 * 24 * 60 * 60 * 1000 || !registrationEmail_(row[1])) {
        sheet.getRange(i + 1, 7).setValue("Delivery review required");
        continue;
      }
      var token = row[3] === "Yes" && row[8] === "Pending email confirmation" ? (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, "") : "";
      // Persist the claim and token hash before the send. Never retry uncertain sends automatically.
      sheet.getRange(i + 1, 7, 1, 2).setValues([["Sending - review if stalled", token ? confirmationHash_(token) : ""]]);
      claimed.push({ row: i + 1, email: row[1], firstName: row[10] || "", token: token });
    }
    if (claimed.length) {
      props.setProperty(countKey, String(count + claimed.length));
      SpreadsheetApp.flush();
    }
  } finally { lock.releaseLock(); }
  claimed.forEach(function(item) {
    try {
      var url = item.token ? REPORT_CONFIRM_ENDPOINT + "?confirmToken=" + encodeURIComponent(item.token) : "";
      var copy = reportMailContent_(item.firstName, url);
      MailApp.sendEmail({ to: item.email, subject: "Your Learn And Lunch 2026 Impact Report is here", body: copy.body, htmlBody: copy.htmlBody, name: "Learn And Lunch", replyTo: "info@learnandlunch.org" });
      sheet.getRange(item.row, 7).setValue("Sent");
    } catch (error) {
      sheet.getRange(item.row, 7).setValue("Delivery review required");
    }
  });
}

function reportMailEscape_(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function reportMailContent_(firstName, confirmationUrl) {
  var greeting = firstName ? "Hi " + firstName.replace(/^'(?=[=+@-])/, "") + "," : "Hello,";
  var intro = "Thank you for taking an interest in our work. We're delighted to share our 2026 Annual Impact Report with you.";
  var message = "This report brings together a year of student-led action, partnerships and advocacy towards building food-secure universities in Uganda. Every step brings us closer to a future where no student has to study hungry.";
  var body = greeting + "\n\n" + intro + "\n\n" + message + "\n\nRead or download your report:\n" + REPORT_URL_2026;
  var button = function(url, label, colour) {
    return '<table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td bgcolor="' + colour + '" style="border:2px solid #111;border-right-width:4px;border-bottom-width:4px"><a href="' + reportMailEscape_(url) + '" style="display:inline-block;padding:13px 20px;color:#111;font-size:16px;font-weight:bold;text-decoration:none">' + label + ' &rarr;</a></td></tr></table>';
  };
  var confirmSection = "";
  if (confirmationUrl) {
    body += "\n\nStay connected with The Campus Update\nYou also asked to receive our newsletter, with stories, research and updates from our campuses. Please confirm your subscription here:\n" + confirmationUrl + "\n\nYour report is already yours to read. If you did not request the newsletter, you can simply ignore this confirmation.";
    confirmSection = '<tr><td bgcolor="#7be4d3" style="padding:25px 28px;border-top:2px solid #111;border-bottom:2px solid #111"><h2 style="font-size:24px;line-height:1.2;margin:0 0 12px">Stay connected with The Campus Update.</h2><p style="margin:0 0 18px;font-size:16px;line-height:1.55">You also asked to receive our newsletter, with stories, research and updates from our campuses. Confirm your email to complete your subscription.</p>' + button(confirmationUrl, "Confirm my subscription", "#ffffff") + '<p style="font-size:13px;line-height:1.5;margin:16px 0 0">Your report is already yours to read. If you did not request the newsletter, simply ignore this confirmation.</p></td></tr>';
  }
  body += "\n\nThank you for being part of the conversation.\nWarmly,\nThe Learn And Lunch team\nEnding campus hunger. Unlocking student success.\nhttps://www.learnandlunch.org/\ninfo@learnandlunch.org\n\nFollow us:\nLinkedIn: https://www.linkedin.com/company/learn-n-lunch/\nInstagram: https://www.instagram.com/learnnlunch/\nTikTok: https://www.tiktok.com/@learn.n.lunch";
  var html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Your 2026 Annual Impact Report</title></head><body style="margin:0;padding:0;background:#f2f2f2;color:#111;font-family:Arial,Helvetica,sans-serif">' +
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#f2f2f2"><tr><td align="center" style="padding:20px 8px"><table role="presentation" width="600" cellspacing="0" cellpadding="0" bgcolor="#ffffff" style="width:100%;max-width:600px;border:2px solid #111">' +
    '<tr><td bgcolor="#111111" style="padding:20px 28px"><a href="https://www.learnandlunch.org/"><img src="https://www.learnandlunch.org/logo.png" width="119" alt="Learn And Lunch" style="display:block;width:119px;height:auto;border:0;color:#fff"></a></td></tr>' +
    '<tr><td bgcolor="#F5B800" style="padding:26px 28px;border-bottom:2px solid #111"><h1 style="font-size:32px;line-height:1.12;margin:0;font-weight:900">Your 2026 Annual Impact Report is here.</h1><p style="font-size:16px;line-height:1.5;font-weight:bold;margin:10px 0 0">Building food-secure universities.</p></td></tr>' +
    '<tr><td><a href="' + REPORT_URL_2026 + '"><img src="https://www.learnandlunch.org/assets/uploads/impact-report-2026-cover.jpg" width="596" alt="2026 Annual Impact Report: Building Food-Secure Universities" style="display:block;width:100%;max-width:596px;height:auto;border:0"></a></td></tr>' +
    '<tr><td style="padding:26px 28px;font-size:16px;line-height:1.6"><p style="margin:0 0 16px;font-weight:bold">' + reportMailEscape_(greeting) + '</p><p style="margin:0 0 16px">' + intro + '</p><p style="margin:0 0 22px">' + message + '</p>' + button(REPORT_URL_2026, "Read the Impact Report", "#F5B800") + '</td></tr>' + confirmSection +
    '<tr><td style="padding:24px 28px;font-size:16px;line-height:1.6"><p style="margin:0 0 14px">Thank you for being part of the conversation.</p><p style="margin:0">Warmly,<br><strong>The Learn And Lunch team</strong></p></td></tr>' +
    '<tr><td bgcolor="#111111" style="padding:20px 28px;color:#fff;font-size:13px;line-height:1.6"><strong>Ending campus hunger. Unlocking student success.</strong><p style="margin:10px 0 0"><a href="https://www.learnandlunch.org/" style="color:#fff">learnandlunch.org</a> &nbsp;|&nbsp; <a href="mailto:info@learnandlunch.org" style="color:#fff">info@learnandlunch.org</a></p><p style="margin:10px 0 0"><a href="https://www.linkedin.com/company/learn-n-lunch/" style="color:#fff">LinkedIn</a> &nbsp;|&nbsp; <a href="https://www.instagram.com/learnnlunch/" style="color:#fff">Instagram</a> &nbsp;|&nbsp; <a href="https://www.tiktok.com/@learn.n.lunch" style="color:#fff">TikTok</a></p><p style="margin:10px 0 0">You received this email because you requested a copy of our report.</p></td></tr></table></td></tr></table></body></html>';
  return { body: body, htmlBody: html };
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
