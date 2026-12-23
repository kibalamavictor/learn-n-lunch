# Annual impact report registration

The Stories and Impact cards intercept Read more, ask for first name, last name, college or organisation, and email (all required), and give a separate unchecked newsletter choice. After the endpoint confirms it has recorded the registration, the browser opens the original PDF directly. There is no report-summary interstitial or embedded viewer. The PDF remains a public static asset; the registration is a lead-capture flow, not private document authorization.

## Deploy in this order

1. Open the existing **Report downloads** spreadsheet, not the private newsletter Subscribers workbook.
2. Extensions → Apps Script. Replace the deployed report script with `scripts/report-downloads.gs` (do not deploy the private `scripts/newsletter.gs` as a web app).
3. Run `setupWorkbook` from the bound editor and approve requested permissions. This preserves the existing Downloads/Summary sheets and creates Report Registrations, sets the bound workbook ID, and enables the report mail function after mail permissions are authorised.
4. Deploy → Manage deployments → Edit the existing web app → New version. Execute as the owner; access as appropriate for the public website. Keep the existing URL in `content/pages/impact.md` or update it if the deployment URL changes. Verify the response is readable from the website. An old endpoint response deliberately cannot unlock the new flow.
5. Push the website changes; the normal CI build generates the pages.

## Controlled live test

Use an authorised test email only. Check that the new Report Registrations row records the first name, last name, college or organisation, email address, exact newsletter selection, registration date, source, and delivery status. Confirm that the original PDF opens directly. Check the real mailbox for the report link, reply-to, and (only when opted in) the confirmation link. Clicking the link opens a confirmation screen; pressing Confirm changes the row to Confirmed – pending newsletter reconciliation. Test an unchecked registration and a duplicate request. Do not activate newsletter marketing for a test address without permission.

The transactional email sends a link, not a 31 MB attachment. MailApp sends via the authorized Google account; the message is named Learn And Lunch and has info@learnandlunch.org as Reply-To, but the actual From address depends on the authorized account. Daily mail availability is checked and initial delivery is capped; review Queued and Delivery review required rows and deliver pending copies after verifying prior delivery and available quota. No automatic retry of uncertain sends.

## Newsletter reconciliation

Report-only rows are never newsletter subscriptions. Pending email confirmation rows are also ineligible. A confirmed row is a request for enrollment, not evidence of active Sender membership. Before adding a confirmed address, reconcile it against the private master and live Sender suppression, bounced, unsubscribed and existing membership records; do not blindly import or resubscribe suppressed contacts. Hold any conflicts for specific re-subscription review. Record the consent wording, registration date, confirmation date and source in the newsletter master. Only activate a new eligible address through the approved Sender signup process after provider verification. If Sender or suppression information is unavailable, keep the request pending. Never expose API credentials or the master workbook to the public web app.

The new frontend and backend have local mock tests, not verified live mail delivery or actual Sender activation.

## Newsletter reader access

Use the direct report URL for the 2026 impact-report newsletter CTA and cover image:
`https://www.learnandlunch.org/assets/uploads/learn-and-lunch-2026-impact-report.pdf?utm_source=campus_update&utm_medium=email&utm_campaign=impact_report_2026`

This opens the full PDF without asking an existing subscriber to register again. Sender's individual click tracking, if enabled, can distinguish recipients; the destination itself is shared and contains no email or personal data. Forwarded links also work; the original public website card continues to request registration. This is not access control for a private PDF.

The report delivery email now uses HTML tables, hosted Learn And Lunch logo and report cover, brand colours, clear buttons, and a plain-text fallback. The optional newsletter confirmation is separate from report access and only appears when the registrant explicitly opts in. Reply-To remains info@learnandlunch.org; actual From remains the authorized Google account.

## Fast access and background delivery (live Version 7)

The registration endpoint no longer invokes full workbook setup for each impact-report request. New registrations are written and flushed before returning success to the browser; the branded mail is sent by the same project's `deliverPendingReportEmails` time-driven trigger (every minute). Enable `REPORT_ASYNC_DELIVERY=YES` in Script Properties only once the trigger exists and is authorized. It processes only rows marked `Auto queued`, claims them before sending, and stores only a hash of the confirmation token. It respects the daily send quota and per-day cap; stalled `Sending - review if stalled` or `Delivery review required` rows need manual review, not automatic resend. Keep the registration worksheet in append-only order during operation. Existing legacy requests are not automatically mailed. If temporarily disabling background delivery, keep the worker running until `Auto queued` rows have been reviewed; setting the property to `NO` restores synchronous delivery for new requests but also pauses the worker. Do not remove the trigger while queued rows still need delivery.

The browser continues requiring a readable version-2 registration success response before opening the original PDF. The email is not required for access and may arrive a minute or more after the report opens. The original PDF is unchanged (31 MB); loading time depends on connection and PDF viewer. Live endpoint timing and receipt of one new email must be checked with an authorized test registration.
