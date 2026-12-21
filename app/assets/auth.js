/* Login/Setup: busy state on submit, prevents double submit */
document.querySelectorAll('[data-busy-form]').forEach((form) => {
  form.addEventListener('submit', () => {
    const btn = form.querySelector('button[type="submit"]');
    if (btn) { btn.setAttribute('aria-busy', 'true'); }
  });
});
