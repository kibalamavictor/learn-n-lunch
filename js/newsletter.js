// Keep the hosted form isolated; warm it before the visitor opens the dialog.
(function () {
  const dialog = document.querySelector("#lnl-news-signup");
  if (!dialog || typeof dialog.showModal !== "function") return;
  const frame = dialog.querySelector("[data-news-frame]");
  const embed = dialog.querySelector("[data-news-embed]");
  const status = dialog.querySelector("[data-news-loading]");
  const section = document.querySelector("[data-newsletter]");
  const saveData = Boolean(navigator.connection && navigator.connection.saveData);
  let trigger;
  let observer;
  let started = false;

  function warmForm() {
    if (started) return;
    started = true;
    if (observer) observer.disconnect();
    frame.addEventListener("load", () => {
      embed.classList.add("is-loaded");
      embed.removeAttribute("aria-busy");
      status.hidden = true;
    }, { once: true });
    frame.src = frame.dataset.src;
  }

  // Begin loading when the signup section is still several screens away.
  // Conserve data when the browser requests it; actual click always loads.
  if (!saveData && section && "IntersectionObserver" in window) {
    observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) warmForm();
    }, { rootMargin: "1800px 0px" });
    observer.observe(section);
  }

  document.querySelectorAll("[data-news-open]").forEach(link => {
    if (!saveData) {
      link.addEventListener("pointerenter", warmForm, { once: true });
      link.addEventListener("focus", warmForm, { once: true });
    }
    link.addEventListener("click", event => {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      trigger = link;
      warmForm();
      dialog.showModal();
    });
  });
  dialog.querySelector("[data-news-close]").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => { if (event.target === dialog) {
    const r = dialog.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
  }});
  dialog.addEventListener("close", () => { if (trigger) trigger.focus(); });
})();
