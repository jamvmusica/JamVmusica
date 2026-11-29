let hideTimer = 0;

/**
 * Show a short status message.
 * @param {string} message
 * @param {number} [ms]
 */
export function toast(message, ms = 3400) {
  const node = document.getElementById('toast');
  if (!node) return;
  node.textContent = message;
  node.classList.add('is-visible');
  clearTimeout(hideTimer);
  hideTimer = window.setTimeout(() => node.classList.remove('is-visible'), ms);
}
