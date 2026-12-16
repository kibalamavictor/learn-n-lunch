const { escapeHtml, resolveAsset } = require("./utils");

function renderDownloadModal(site, form = {}) {
  const prefix = form.headingPrefix || "Enter your email to access";
  const [markWord, ...restWords] = prefix.split(" ");
  const submitEmail = form.submitEmail || site.contact?.email || "info@learnandlunch.org";

  return `
  <dialog class="lnl-dl-modal" id="lnl-report-download" aria-labelledby="lnl-dl-title" data-submit-email="${escapeHtml(submitEmail)}" data-submit-endpoint="${escapeHtml(form.submitEndpoint || "")}">
    <button type="button" class="lnl-dl-modal__close" data-dl-close aria-label="Close">&times;</button>

    <form class="lnl-dl-form" data-dl-form novalidate>
      <h2 id="lnl-dl-title" class="lnl-dl-modal__title">
        <span data-dl-legacy-heading><span class="lnl-dl-modal__mark">${escapeHtml(markWord)}</span> ${escapeHtml(restWords.join(" "))} <span data-dl-report></span></span>
        <span data-dl-access-heading hidden>Complete the Form Below to Download Our Annual Impact Report</span>
      </h2>

      <div class="lnl-dl-form__grid" data-dl-personal-details>
        <label class="lnl-dl-field">
          <span>First name<span class="lnl-dl-field__req">*</span></span>
          <input class="form-input" type="text" name="firstName" maxlength="160" autocomplete="given-name" required>
        </label>
        <label class="lnl-dl-field">
          <span>Last name<span class="lnl-dl-field__req" data-dl-required hidden>*</span></span>
          <input class="form-input" type="text" name="lastName" maxlength="160" autocomplete="family-name">
        </label>
      </div>

      <label class="lnl-dl-field" data-dl-organization>
        <span>College or organisation<span class="lnl-dl-field__req" data-dl-required hidden>*</span></span>
        <input class="form-input" type="text" name="organization" maxlength="160" autocomplete="organization">
      </label>

      <label class="lnl-dl-field">
        <span>Email<span class="lnl-dl-field__req">*</span></span>
        <input class="form-input" type="email" name="email" autocomplete="email" required>
      </label>

      <div data-dl-registration hidden>
        <label style="display:flex;gap:10px;align-items:flex-start;font-size:0.92rem;">
          <input type="checkbox" name="newsletterConsent" value="yes" style="margin-top:4px;">
          <span>Also subscribe me to The Campus Update, Learn And Lunch's newsletter. I can unsubscribe at any time.</span>
        </label>
      </div>

      <input type="text" name="_gotcha" class="lnl-dl-form__honeypot" tabindex="-1" autocomplete="off" aria-hidden="true">

      <button type="submit" class="lnl-mn-download lnl-dl-form__submit">${escapeHtml(form.submitLabel || "Submit")}</button>
      <p class="lnl-dl-form__error" data-dl-error role="alert"></p>
      <p class="lnl-dl-form__note" data-dl-consent>${escapeHtml(form.consentNote || "Your details will be recorded to administer report access. This does not subscribe you to our newsletter.")}</p>
    </form>

    <div class="lnl-dl-success" data-dl-success hidden>
      <span class="lnl-mn-chip lnl-mn-chip--green" aria-hidden="true"></span>
      <h2 class="lnl-dl-modal__title" tabindex="-1" data-dl-success-title>${escapeHtml(form.successTitle || "Thank you! Your download is starting.")}</h2>
      <p>${escapeHtml(form.successBody || "If the PDF doesn't open automatically, use the button below.")}</p>
      <a class="lnl-mn-download" href="#" download data-dl-again>${escapeHtml(form.againLabel || "Download again")}</a>
    </div>
  </dialog>`;
}

function reportAccessAttrs(depth, post) {
  return post?.reportAccess && post.reportPdf
    ? ` data-report-download data-report-open data-report-pdf="${escapeHtml(resolveAsset(depth, post.reportPdf))}" data-report-title="${escapeHtml(post.title)}"`
    : "";
}

module.exports = { renderDownloadModal, reportAccessAttrs };
