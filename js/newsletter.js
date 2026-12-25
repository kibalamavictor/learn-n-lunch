// Keep the hosted form as a functional fallback. The branded dialog is a
// progressive enhancement, and contact data goes directly to Sender.
(function () {
  const dialog = document.querySelector("#lnl-news-signup");
  if (!dialog || typeof dialog.showModal !== "function") return;
  const frame = dialog.querySelector("[data-news-frame]");
  let trigger;
  document.querySelectorAll("[data-news-open]").forEach(link => {
    link.addEventListener("click", event => {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      trigger = link;
      if (!frame.hasAttribute("src")) frame.src = frame.dataset.src;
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
