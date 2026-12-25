# The Campus Update — email design

Sender identity: **Learn And Lunch <info@learnandlunch.org>** (approved). Reply-to: same address.

`campus-update.html` is a provider-neutral, reusable HTML **source template**, not a live campaign. It adapts the repository's DESIGN-SYSTEM.md for email: #F5B800, #2F9F82, #7be4d3, black borders, white backgrounds, Anton and Nunito with installed system-font fallbacks. It uses the existing hosted logo on black. Tables, inline styling, and simple borders replace complex website interactions and shadows for inbox compatibility.

Replace every `{{field}}` with escaped issue content, verified HTTPS image/story URLs, the organisation's confirmed postal address, and the selected provider's per-recipient unsubscribe mechanism. Do not send if any placeholders remain (except provider-native merge fields whose substitution has been verified), or if sender authentication/recipient permission is unverified. Use the provider's native suppression list and include required sender branding if using a free plan.

Recommended sequence: issue label, editorial introduction, one lead story with real photography, two brief updates, one participation CTA and a mandatory footer. Reuse, remove or add update rows as appropriate; avoid filler. Include a plain text alternative in each campaign.

Before launch: test in Gmail, Outlook, Apple Mail, mobile and images-off mode; verify hosted images, links, unsubscribe behavior, sender and reply-to. This template does not send email, import contacts or activate any service.

`campus-update-preview.html` is a non-sendable visual sample based on published LNL stories. Its unsubscribe link is intentionally inactive; its local logo path is for browser preview only.

## Operational setup — Sender, zero additional cost

**Source of truth:** the final private Google master workbook, Subscribers tab. The existing 479 contacts were confirmed by the owner as explicitly opted in on 16 December 2026. Sender is the authority for delivery eligibility and suppression. Keep data out of this repository, including exports, API keys and the master workbook ID.

### 1. Account and delivery (not yet connected)

- Open [Sender](https://www.sender.net/pricing/free-plan/) using the organisation's approved sender identity. Use Free Forever, not a paid plan; no payment method required. The 2,500-contact / 15,000-email allowance includes tests and automations as applicable; consult the dashboard before sending. Free branding is required.
- Add and verify info@learnandlunch.org as the campaign sender and reply-to. In Sender, open the domain authentication setup and use only the values generated for this account. Preserve Zoho MX records and existing SPF/DKIM; do not create a second SPF record. Check authentication and DMARC alignment from an actual received test. Do not assume that verifying a Google profile photo authenticates Sender or guarantees a visible avatar.
- Set the organisation's real postal address in Sender. Enable one-click unsubscribe and leave Sender branding enabled. No sending automation for the initial import.

### 2. Private master workbook

1. Confirm restricted sharing and make a private backup in Google Drive. Open the final workbook, check its Subscribers headers: email, full_name, institution, source. Do not use the deleted upload. 
2. Open Extensions → Apps Script in that workbook. Paste scripts/newsletter.gs into a bound Apps Script project. Save; run setupWorkbook once and authorize. **Do not deploy a public web app.** If the older web app was ever deployed, retire it in Manage deployments before launch. The local source does not disable an earlier deployed version.
3. Review the audit log and original 479 contacts before selecting Record confirmed legacy consent in the LNL Newsletter menu. Confirm the owner approval dialog. The recorded date is when the consent assertion was recorded, not a fabricated original signup date. Invalid addresses, unexpected headers and duplicates halt the process.
4. Create one dedicated Sender group named **The Campus Update**. Prepare the one-time email-only Sender Import tab using the menu. Download only that tab as CSV privately; review it against the approved list. Import once into the group in Sender, with consent confirmed and any automation disabled. Do not reimport people who opted out. Delete the downloaded CSV and, after reconciliation, remove access to the temporary import tab (but retain the import-prepared markers).
5. In Sender use explicit required consent, CAPTCHA and single opt-in for the dedicated newsletter signup form (owner approved on 25 December 2026). Only verified form signups and the reviewed initial import may enter this group. Single opt-in does not independently prove ownership of an address.
6. Generate a Sender API token from its settings and store it privately in the bound script's Project Settings → Script Properties with key SENDER_API_TOKEN. Set SENDER_GROUP_ID to the dedicated group's ID. Do not paste a token in chat, terminal history, source files or the website. Test Refresh from Sender manually first. Confirm status counts against Sender dashboard. Leave SENDER_DOI_GROUP_VERIFIED unset for the single-opt-in group; unknown contacts are reported for manual consent review rather than added on the basis of provider status alone. Consider a daily time-driven trigger after several successful runs. This is pull-only; it never activates or sends to a subscriber in Sender.
7. A provider non-active status suppresses the contact locally. A previously suppressed contact stays suppressed even if Sender reports active; the conflict is counted for review. Previously unknown non-active contacts in a verified group are retained as suppressed records without inferring consent. A changed Sender ID is held for review instead of being accepted as a new identity. Missing previously synced rows are held for review. Provider status, not the Sheet, controls actual campaign delivery. Verify and suppress unconsented or disputed contacts directly in Sender prior to selecting campaign recipients. The Script refresh is not a substitute for this check.

### 3. Website activation

Set Site Settings → Newsletter → Sender signup form URL (or newsletter.signupUrl in content/settings/site.json) to the verified HTTPS hosted form share URL. Enable Verified signup (newsletter.signupVerified=true) only after testing the live required-consent form, duplicate handling and provider suppression, then build and publish. Until configured, the site says subscriptions are opening soon and does not collect addresses. The provider owns signup validation and unsubscribe. The branded website dialog warms the isolated hosted form when the footer approaches the viewport or the user focuses or hovers the Subscribe link (except on Save-Data connections), retains the original footer link as a no-JavaScript fallback, and never collects contact details itself. Never expose a private API token or sheet ID to the frontend.

**25 December 2026 setup:** Sender form `The Campus Update — website signup` is published at `https://stats.sender.net/forms/bk5RBX/view`, uses The Campus Update group, mandatory explicit consent, single opt-in and invisible reCAPTCHA. The owner requested no confirmation email for this signup. The form and success state use the site's white, black, yellow and mint design. Browser-tested the website dialog against the live hosted form: unchecked consent blocked submission, a repeat checked submission showed success and the same single contact record remained. Promotional unsubscribe via the Sender subscriber profile returned success; the test address was left unsubscribed for marketing. This is not a test of the link inside an actual received campaign; that remains part of campaign QA. Website activation is enabled in local source; build and deploy to make it live. The report-download checkbox flow is separate and unchanged. No Sheet synchronization was enabled or changed by this work. The speed optimization preloads the form on approach to the footer; Sender receives the ordinary iframe visit before click in that case, but no subscriber details are sent without submission.

### 4. Editorial and campaign workflow

The Campus Update is our branded recurring email. Default proposed schedule: monthly, with special issues only when useful. Start from the existing HTML design. Create a private issue JSON with subject, issue_label, preheader, intro, feature_category, feature_image, feature_image_alt, feature_title, feature_summary, feature_url, update_one_title, update_one_summary, update_one_url, update_two_title, update_two_summary, update_two_url, action_summary, postal_address. All values must be approved; URLs must use HTTPS.

Run `node scripts/render-newsletter.js /private/issue.json /private/new-issue-folder` to generate import-only HTML and plain text. The renderer escapes text and preserves Sender's documented unsubscribe merge field. Never place a recipient list or campaign drafts containing private content in the public repository.

In Sender: create an unsent campaign, fill in subject/preheader, select Custom HTML email and paste sender-draft.html. Set sender and reply-to to info@learnandlunch.org. Check Sender's required footer/branding and plain text behavior. Send internal tests, including Gmail and Outlook, verify the unsubscribe workflow on a dedicated test subscriber, open all links, check images-off/mobile, and verify headers show SPF/DKIM/DMARC results. Review the recipient group and suppressions and verify quota. Obtain editorial and recipient approval before pressing Send. Do not automate mass sending. Record the issue and results in Newsletter Campaigns. After initial import, never use the original legacy file as a recipient list.

At 479 recipients, one monthly issue consumes roughly 479 deliveries (3.2% of 15,000); 4 issues about 1,916 before tests or automation. Capacity is not editorial justification to send more frequently. Stop or review if quotas, authentication, complaints, bounces or consent are in doubt. Never guarantee 100% inbox placement.

### 5. Verification

Local test: `node --test scripts/newsletter.test.js`. Site build: `npm run build`. Live acceptance requires a verified Sender account, domain authentication, configured master workbook script, successful test pull, tested form link, real unsubscribe test and an approved campaign. No live contact import or campaign is performed by these scripts. The provider API is based on [group subscribers](https://api.sender.net/groups/subscribers/), and the email footer on [Sender's custom HTML guide](https://www.sender.net/help/email-design-and-templates/importing-custom-html/).


## 6. Welcome automation and account-review gate

The welcome workflow is a draft: [LNL | Campus Update welcome](https://app.sender.net/automation/builder/dGZ7gL). It has one trigger (subscriber joins the Campus Update group), one branded email, and no repeat setting. Do not activate until the initial import has been reconciled, the current single-opt-in form works end to end, and Sender confirms its trigger behavior. Never enroll existing subscribers retroactively. Confirm that an opt-out cannot cause another welcome send or enable marketing merely by refreshing Sheets. The extra ecommerce workflow was superseded; leave it inactive.

The reusable source is welcome.html. Replace the postal-address placeholder with the approved organisational mailing address privately before sending. The automation editor's default HTML uses {$unsubscribe_link} (distinct from the campaign editor's documented merge token); check the editor and real received test before sending. Keep required free-plan branding intact. Welcome subject: Welcome to The Campus Update. Preview text: Thank you for joining our movement to end campus hunger.

## 7. Google Apps Script standalone fallback

If Extensions → Apps Script errors even under the correct account, open the official Apps Script homepage in that same authenticated account and create a private standalone project (do not share or deploy it). Paste the tested newsletter.gs source. In Project Settings → Script Properties, set NEWSLETTER_SHEET_ID to the exact master workbook ID from its URL. Run setupWorkbook from the editor after verifying the target, headers, access and permissions. The script opens only that selected workbook. Do not paste the private ID or tokens into source or public pages.

For a standalone project, the owner must review the precise original list and uniquely set CONFIRM_LEGACY_CONSENT=YES in private Script Properties before executing recordLegacyConsent. The script consumes the flag after successful recording, refuses a second run and checks exactly 479 valid unique addresses and empty operational fields. Do not enable a trigger before a manual test succeeds. Google may request OAuth permission to edit spreadsheets and reach Sender; the owner must review and authorize that permission. Keep any API token private and revoke it if exposed. This fallback is prepared but has not been installed or run against live data.

## 8. Recurring editorial operations

The private master spreadsheet now includes Editorial Calendar (12 proposed monthly issues), Launch Checklist (19 one-time readiness gates), and Campaign QA (13 recurring checks with Pending / Pass / Fail statuses). The January–December 2027 calendar is a proposal, not a sending schedule; shift it if the launch date changes. Do not pre-mark future campaigns as approved. The existing Newsletter Campaigns and Newsletter Performance tabs record actual campaign IDs, approval and delivered engagement results rather than editorial forecasts.

For each issue, use the existing issue ID as the join key across the editorial calendar, QA register, campaign register and performance sheet. Append a new set of Campaign QA rows for each issue and initially mark every check Pending. Maintain the live Sheet as the working register, not a static copy in the website repository.

Proposed production cadence relative to the approved send date:
- T-14 days: communications lead selects the theme, evidence owner, one primary CTA and target consented audience.
- T-10 days: collect permission-cleared photography, approved factual claims, validated URLs, and current programme/partner status. Avoid identifiable student stories without informed consent.
- T-7 days: draft the subject, preheader, copy, image alt text and plain-text companion.
- T-4 days: review factual accuracy, branding, accessibility and footer. Build the unsent campaign with the approved sender and verified mailing address.
- T-2 days: run Campaign QA in Gmail, Outlook, mobile and images-off mode; test links and unsubscribe on authorized test contacts. Check Sender live quota and recipient suppressions. Record reviewer, date and evidence for each check.
- T-1 day: obtain final editorial and recipient sign-off. A passed checklist is not authorization to send; the account owner explicitly approves the actual issue, audience and send time.
- T+1 and T+7 days: review aggregate delivery, click, bounce and unsubscribe reports. Investigate anomalies; do not use open rates alone as proof of engagement. Log outcomes and lessons for the next edition.

Sender brand settings were saved with #F5B800 accent, #FFFFFF light background, #000000 dark/headline background and typography Anton/Nunito with Arial fallbacks. Use #2F9F82 as a supporting colour in individually designed blocks. The existing logo was preserved; the LinkedIn link was corrected to the organization's website-listed company profile. These settings apply to new branded blocks and templates; existing campaign designs must be checked individually rather than assumed to update.

No customer/subscriber records, account credentials or private workbook ID belong in a published web page or repository. Keep sender review, public form publication, import, and automation activation separate gates.

## 9. Campus ambassador story intake and editorial review

Use the restricted Google Form created for LNL campus ambassadors and the separately linked, private response spreadsheet. Do not put their URLs or contributor data in this public repository. The form is unpublished until an owner reviews and approves distribution to authorised contributors. It collects respondent email solely for editorial follow-up; this does not constitute marketing consent or trigger a welcome email. Never transfer respondent emails to the subscriber workbook or Sender automatically.

**Submission and review workflow**

1. Ambassador submits campus/university, headline, timeframe, narrative, evidence, media permission status, and optional restricted media link. Identifiable or sensitive personal details should not be submitted; never request evidence of a person's hardship in the form.
2. Editorial coordinator assigns a unique story ID (e.g. ST-2027-001), records receipt date, campus, internal reviewer, status, priority, and suggested issue ID in a private editorial queue. Retain the response sheet as raw intake; never overwrite a contributor's original submission.
3. Verify each factual claim and figure with documented sources and a programme lead. A link to a photo is not evidence of consent. Hold any potentially identifying media until the relevant publication rights are confirmed privately.
4. Review the story for relevance, accuracy, safeguarding, accessibility and editorial tone. For changes, follow up with the contributor using the collected email. Never reveal individual recipients' hardship details.
5. Mark status as Received → In verification → Editorial review → Approved → Scheduled → Published. Alternative outcomes: Needs clarification, Held (permissions), Declined. Only Approved and Scheduled items may be considered for publication. Verify issue ID, approval date, reviewer, permission evidence reference, and published URL.
6. Archive or restrict raw story assets under the team's retention policy. Do not publish the response spreadsheet. Give access only to necessary editorial staff after owner approval.

Suggested private queue columns: story_id, received_date, response_reference, campus, headline, story_type, priority, reviewer, verification_status, permissions_status, editorial_status, suggested_issue_id, approved_by, approved_on, published_url, follow_up.

Suggested intake rhythm: ambassadors submit by T-10 days relative to issue date; editorial coordinator checks submissions within 2 working days; programme/safeguarding review by T-4; approved copy enters Campaign QA before scheduling.

## 10. Audience segmentation

Sender has five empty role groups: Audience | Students, Audience | Institutions, Audience | Partners, Audience | Donors, Audience | Supporters. These are audience labels within Sender, not separate newsletter subscriptions. Keep the main The Campus Update group as the one consented newsletter population and never connect the roles to the welcome automation.

| Role | Evidence required | Suitable content |
| --- | --- | --- |
| Students | Self-identified current student | Student events, campus initiatives, advocacy |
| Institutions | Verified affiliation with university, student affairs, research or institutional representative | Research, policy, institutional engagement |
| Partners | Confirmed active or prospective partner relationship, recorded by partnerships team | Partnership news, collaborative opportunities |
| Donors | Verified donor relationship from authorised organisational records | Impact, accountability and fundraising updates |
| Supporters | Explicit self-identification or confirmed supporter relationship | Movement news, volunteering, advocacy |

Maintain a private classification register keyed by normalized email or existing Sender subscriber ID: audience_roles, role_source, verified_on, verified_by, role_review_status. Keep this separate from the exact Subscribers columns used by the sync script. A subscriber may have multiple roles; missing evidence means unclassified, not guessed. Do not infer donor status, student identity or partner status from a domain or name. No new subscribe event may be created by classifying a contact. Assign roles only to an existing verified subscriber after initial import and opt-out reconciliation. For targeted campaigns, check membership in the main consented group AND intended roles AND active status; exclude suppressed, bounced, disputed or unconfirmed addresses; use a single deduplicated campaign recipient union and verify the final count. Do not send separate overlapping campaigns with identical content. Test segmentation and suppressions on authorised test contacts before live use. Changes to classifications must not change subscription status. Never import the classification register as a new signup list.

## 11. Special-purpose branded campaign templates

Four purpose-specific starter files live in `starters/`: event.json, research.json, impact.json, partnership.json. Each is an intentionally blank content specification, not a sendable campaign. Use the shared responsive `special-purpose.html` design and `scripts/render-special-newsletter.js` to create the final HTML, subject, preheader, and plain-text companion. The shared masthead uses the approved logo, yellow/black brand palette, green detail block, Anton/Nunito with fallbacks and mandatory unsubscribe/address footer; the content sections and CTA change by campaign type.

- Event invitation: approved date/time/timezone, venue, eligibility, cost/deadline, registration link.
- Research release: scope, verified findings, method/sample, limitations, report link.
- Impact report: reporting period, verified outcomes, measured reach, evidence and limitations, full report link.
- Partnership announcement: approved partner name, shared purpose, confirmed status, agreed next steps, approved public link. Obtain both parties' communications approval first.

Copy the appropriate starter into a private working directory, complete every field with approved, non-placeholder content and run:

`node scripts/render-special-newsletter.js /private/approved-event.json /private/event-campaign-output`

No data is uploaded or sent by the renderer. Import the resulting HTML manually into a new unsent Sender campaign; check the native unsubscribe and free-plan footer in a real test, paste subject and preheader, and follow Campaign QA. Keep the main signup/welcome automation inactive until verified. Sender HTML drafts have not been created from these starters because no actual event, research release, published impact report, or approved partnership announcement was provided. Do not publish fabricated example content.

Technical tests: `node --test scripts/newsletter.test.js` (13 local checks, including all four purpose types, incomplete input, URL scheme, escaping, header injection and suppression protections). Tests do not verify live Sender substitution or delivery.

## 12. Editorial approval and team handoff

The private campus story response workbook now holds Editorial Approval, Contributor Guidelines and Team Responsibilities tabs. Keep the raw Google Forms response tab intact. Assign unique story IDs and record the intake reference, campus, headline, received date, editor, factual evidence, media clearance, safeguarding, exact approved version, independent approver, approval date and issue ID. The readiness formula in Q2 applies to the full column; do not enter values in Q or sort only a subset of columns. Never treat a ready story as authorization to send. When approved copy changes, reset the editorial status to Editorial review, and clear approval date/name until the revised version is signed off. A Published story stays outside the next issue readiness queue; record its published URL. The formula is an advisory gate, not an access control or an automated publishing mechanism. An authorised reviewer must verify actual evidence and identity, not merely nonblank cells.

Use values Pass / Pending / Fail for fact check and safeguarding; Cleared / No media / Pending / Hold for media rights; Received / In verification / Needs clarification / Editorial review / Held / Approved / Scheduled / Published / Declined for editorial status. The editor and final approver must be different people. For evidence and approvals, use restricted, stable document version references rather than public links. Assign specific individuals and backup operators only after the owner authorizes access. Urgent correction or media consent withdrawal: stop pending publication, alert the designated approver, record the correction and date, reconsider already published material. No user-specific personnel assignments, access grants, or form publication have been made.

## 13. Subscriber preferences (manual, zero-cost first release)

**Subscriber-facing mechanism:** the local recurring, special-purpose and welcome HTML sources have a separate Request a preference change mailto link with prefilled subject and body. Plain-text campaign renderers include an equivalent email instruction. In drafts already created in Sender, add the same footer text and link before launch; test in an actual received message. The normal provider unsubscribe remains prominently available and independent. Do not tell recipients they must request permission to unsubscribe. The sender mailbox must be monitored before offering this preference path to subscribers. No additional signup form, paid preference centre or credentials are needed.

Proposed choices:
- Monthly digest only (default for a confirmed existing contact without a special-alert preference).
- Monthly digest plus selected occasional alerts, choosing one or more of events, research, impact, partnerships and advocacy.
- Optional self-identified audience roles: student, institution, partner, donor, supporter. A role is not a topic opt-in or a new signup. Do not disclose or infer private donor status.
- To stop all mail, use the original unsubscribe link; any directly received stop-mail request must be handled promptly in Sender as well.

**Operator process:** check the organisational mailbox every working day and immediately before every campaign. Log requests in the master workbook's Preference Requests tab; each request gets one unique ID, original received date, subscriber address, restricted source reference, requested topics/frequency/roles, verification status/date, existing Sender status, action status, operator, processing date, existing Sender ID or reference, consent check, and notes. Don't overwrite prior requests. Avoid copying full email threads or unnecessary sensitive details. For plain email preference requests, independently confirm control of the exact existing subscribed address (e.g. reply to that address with a unique request reference and require a matching reply), using only the operational mailbox; no extra marketing. If request is unverified, conflicts, refers to an unknown address, or has changed Provider ID, hold the affected contact and do not grant broader preferences. Never disclose whether another address is subscribed. For any opt-out request use the suppression procedure; don't delay the native unsubscribe and do not re-enroll through this process.

Use verified / pending / disputed in Verification status and received / applied / held / declined in Action status. Apply only the latest verified, complete preference for a matching existing active subscriber (check the historical log for newer unresolved requests and conflicting records). Record independent confirmation, consent status, date, and Sender action in each request row. Do not create a subscriber while processing preferences. Maintain topic/frequency preference mappings in the existing restricted register; use sender audience groups only for confirmed roles and apply exclusions to the actual campaign recipient selection. Do not send special alerts to those without verified matching topic permission, to monthly-only contacts, or while an affected request is unresolved. For regular monthly digest, established confirmed active newsletter consent is sufficient unless the user has opted out, asked to pause, or has a request requiring hold. Never send beyond the original consent scope. A later explicit unsubscribe always takes precedence over previous positive preferences.

`scripts/newsletter-preferences.js` implements a read-only decision function for future pre-send validation using reconciled consent, active live status, matching ID, main group, verified latest preference and campaign kind/topic. It returns advisory eligibility for human review; not a send authorization. It does not synchronize or alter Sender, the Sheet, or anyone's preferences, and does not automatically construct campaign recipients. Until live reconciliation has been installed and tested, the newsletter operator must compare the proposed recipient list against the current Sender suppression state and preference request log manually, verify exclusions and deduplicate before approval. If the check cannot be performed, hold the campaign.

16 local technical tests pass, including the prior safety suite, preference restrictions, and preference/unsubscribe footer separation. Actual hosted sender behavior, mailbox process, and end-to-end live delivery require controlled tests before launch. No live preference changes, sends, contact imports or campaign activations occurred.

### Mandatory social footer

Every newsletter, welcome, special-purpose, and transactional report-delivery email must include clickable LinkedIn (https://www.linkedin.com/company/learn-n-lunch/), Instagram (https://www.instagram.com/learnnlunch/) and TikTok (https://www.tiktok.com/@learn.n.lunch) links, including their plain-text alternatives. Use the website's official profiles without share-tracking parameters. Verify links in any previously saved Sender campaign or automation before sending; brand defaults do not retroactively modify existing designs.
