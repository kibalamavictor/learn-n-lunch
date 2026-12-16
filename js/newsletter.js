// Legacy footer form compatibility. Never report a subscription without a
// confirmed provider result. New pages link directly to the verified form.
document.querySelectorAll("[data-news-form]").forEach(function (form) {
  form.addEventListener("submit", function (event) {
    event.preventDefault();
    var error = form.querySelector("[data-news-error]");
    if (error) error.textContent = "Subscriptions are not yet open. Please check back soon.";
  });
});
