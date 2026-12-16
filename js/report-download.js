(function initReportDownload() {
  const modal = document.getElementById("lnl-report-download");
  const triggers = document.querySelectorAll("[data-report-download]");
  if (!modal || !triggers.length || typeof modal.showModal !== "function") return;

  const form = modal.querySelector("[data-dl-form]");
  const success = modal.querySelector("[data-dl-success]");
  const successTitle = modal.querySelector("[data-dl-success-title]");
  const reportLabel = modal.querySelector("[data-dl-report]");
  const againLink = modal.querySelector("[data-dl-again]");
  const errorEl = modal.querySelector("[data-dl-error]");
  const submitBtn = form.querySelector("[type=submit]");
  const submitLabel = submitBtn.textContent;
  const submitEmail = modal.getAttribute("data-submit-email") || "info@learnandlunch.org";
  const submitEndpoint = (modal.getAttribute("data-submit-endpoint") || "").trim();
  const STORAGE_KEY = "lnl-report-lead";
  const ACCESS_PREFIX = "lnl-report-access:";
  const inlineTrigger = document.querySelector("[data-report-inline]");
  const details = form.querySelector("[data-dl-personal-details]");
  const organization = form.querySelector("[data-dl-organization]");

  function isReportAccess(trigger) {
    return trigger.hasAttribute("data-report-open");
  }

  function reportPath(trigger) {
    return trigger.hasAttribute("data-report-inline")
      ? window.location.pathname
      : new URL(trigger.href, window.location.href).pathname;
  }

  function hasAccess(trigger) {
    try { return sessionStorage.getItem(ACCESS_PREFIX + reportPath(trigger)) === "1"; }
    catch (error) { return false; }
  }

  function rememberAccess(trigger) {
    try { sessionStorage.setItem(ACCESS_PREFIX + reportPath(trigger), "1"); }
    catch (error) { /* The inline page can still be unlocked without storage. */ }
  }

  function revealReport() {
    const template = document.querySelector("[data-report-content]");
    const viewer = document.querySelector("[data-report-viewer]");
    const gate = document.querySelector("[data-report-gate]");
    if (!template || !viewer || !gate) return;
    if (!viewer.firstChild) viewer.appendChild(template.content.cloneNode(true));
    gate.hidden = true;
    modal.close();
  }

  async function postReportAccess(payload) {
    if (!submitEndpoint) throw new Error("Report access endpoint not configured.");
    // A readable application response is required before granting access.
    // Do not automatically retry: the server may already have recorded the request.
    const response = await fetch(submitEndpoint, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload)
    });
    if (!response.ok) throw new Error("Report access submission failed.");
    const result = await response.json();
    if (result.ok !== true || result.ignored) throw new Error("Report access was not confirmed.");
  }

  let activeTrigger = null;
  let submitting = false;

  function readLead() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    } catch (error) {
      return null;
    }
  }

  function saveLead(lead) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(lead));
    } catch (error) {
      // Private browsing can block storage; the visitor just sees the form again next time.
    }
  }

  function setError(message) {
    errorEl.textContent = message || "";
  }

  function startDownload(href) {
    const link = document.createElement("a");
    link.href = href;
    link.download = "";
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  async function postToSheet(payload) {
    // One request only. Apps Script writes on receive; a CORS retry would duplicate the row.
    await fetch(submitEndpoint, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload)
    });
  }

  async function postToEmailFallback(payload) {
    const response = await fetch("https://formsubmit.co/ajax/" + encodeURIComponent(submitEmail), {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(
        Object.assign(
          {
            _subject: "Report download — " + payload.report,
            _template: "table",
            _captcha: "false",
            _replyto: payload.email || ""
          },
          payload
        )
      )
    });
    const result = await response.json().catch(function () {
      return {};
    });
    if (!response.ok || result.success === false || result.success === "false") {
      throw new Error("Could not send download request.");
    }
  }

  function buildPayload(lead, trigger, returning) {
    return {
      firstName: lead.firstName || "",
      lastName: lead.lastName || "",
      organization: lead.organization || "",
      email: lead.email || "",
      report: trigger.getAttribute("data-report-title") || "",
      returning: returning ? "Yes" : "No",
      page: window.location.pathname
    };
  }

  function openModal(trigger) {
    activeTrigger = trigger;
    const access = isReportAccess(trigger);
    // Only the email is requested for the report; retain existing framework fields.
    details.style.display = access ? "none" : "";
    organization.style.display = access ? "none" : "";
    form.elements.firstName.required = !access;
    ["firstName", "lastName", "organization"].forEach(function (name) {
      form.elements[name].disabled = access;
    });
    reportLabel.textContent = trigger.getAttribute("data-report-title") || "report";
    form.hidden = false;
    success.hidden = true;
    submitting = false;
    submitBtn.disabled = false;
    submitBtn.textContent = submitLabel;
    setError("");
    modal.showModal();
    const first = form.querySelector(access ? 'input[name="email"]' : 'input[name="firstName"]');
    if (first) first.focus();
  }

  triggers.forEach(function (trigger) {
    trigger.addEventListener("click", function (event) {
      if (isReportAccess(trigger)) {
        event.preventDefault();
        if (hasAccess(trigger)) {
          if (trigger.hasAttribute("data-report-inline")) revealReport();
          else window.location.assign(trigger.href);
        } else {
          openModal(trigger);
        }
        return;
      }
      const lead = readLead();
      if (lead && lead.email) {
        if (submitEndpoint) postToSheet(buildPayload(lead, trigger, true)).catch(function () {});
        return;
      }
      event.preventDefault();
      openModal(trigger);
    });
  });

  modal.querySelector("[data-dl-close]").addEventListener("click", function () {
    if (!submitting) modal.close();
  });

  modal.addEventListener("cancel", function (event) { if (submitting) event.preventDefault(); });

  modal.addEventListener("click", function (event) {
    if (event.target === modal && !submitting) modal.close();
  });

  modal.addEventListener("close", function () {
    if (activeTrigger && !activeTrigger.closest("[hidden]")) activeTrigger.focus();
  });

  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (submitting || !activeTrigger) return;
    setError("");

    if (form.elements._gotcha && form.elements._gotcha.value) return;

    if (!form.checkValidity()) {
      form.reportValidity();
      setError(isReportAccess(activeTrigger) ? "Please enter a valid email address." : "Please add your first name and a valid email.");
      return;
    }

    const data = new FormData(form);
    const lead = {
      firstName: String(data.get("firstName") || "").trim(),
      lastName: String(data.get("lastName") || "").trim(),
      organization: String(data.get("organization") || "").trim(),
      email: String(data.get("email") || "").trim()
    };

    submitting = true;
    submitBtn.disabled = true;
    submitBtn.textContent = "Sending…";

    try {
      const payload = buildPayload(lead, activeTrigger, false);
      if (isReportAccess(activeTrigger)) {
        await postReportAccess(payload);
      } else if (submitEndpoint) {
        await postToSheet(payload);
      } else {
        await postToEmailFallback(payload);
      }
    } catch (error) {
      submitting = false;
      submitBtn.disabled = false;
      submitBtn.textContent = submitLabel;
      setError("Something went wrong. Please try again or email " + submitEmail + ".");
      return;
    }

    if (isReportAccess(activeTrigger)) {
      rememberAccess(activeTrigger);
      form.reset();
      if (activeTrigger.hasAttribute("data-report-inline")) revealReport();
      else window.location.assign(activeTrigger.href);
      return;
    }

    saveLead(lead);
    const href = activeTrigger.getAttribute("href");
    againLink.setAttribute("href", href);
    form.hidden = true;
    form.reset();
    success.hidden = false;
    successTitle.focus();
    startDownload(href);
  });

  if (inlineTrigger) {
    if (hasAccess(inlineTrigger)) revealReport();
    else openModal(inlineTrigger);
  }
})();
