// Layer 7 Core Browser Module: Accessible Clipboard Copy & Live-Region Feedback
// Zero dependency on app shell state.

const copyFeedbackTimers = new WeakMap();
let lastAnnouncedCopyMsg = "";

export function legacyClipboardCopy(text) {
  const previousFocus = document.activeElement;
  const field = Object.assign(document.createElement("textarea"), { value: text });
  field.setAttribute("readonly", "");
  field.style.cssText = "position:fixed;inset-block-start:0;opacity:0";
  document.body.append(field);
  field.select();
  try {
    return document.execCommand("copy");
  } finally {
    field.remove();
    previousFocus?.focus?.({ preventScroll: true });
  }
}

export async function writeClipboardRaw(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return Boolean(legacyClipboardCopy(text));
  }
}

export function reportCopyStatus(button, ok, successLabel = "Copied") {
  if (!button) return;
  const tip =
    button.nextElementSibling && button.nextElementSibling.classList?.contains("sc-copy-tip")
      ? button.nextElementSibling
      : null;
  clearTimeout(copyFeedbackTimers.get(button));
  button.removeAttribute("data-copied");
  button.removeAttribute("data-failed");
  let message = ok ? successLabel : "Copy failed";
  if (message === lastAnnouncedCopyMsg) message += "\u00A0";
  lastAnnouncedCopyMsg = message;
  if (tip) tip.textContent = "";
  void button.offsetWidth;
  button.setAttribute(ok ? "data-copied" : "data-failed", "");
  if (tip) {
    requestAnimationFrame(() => {
      tip.textContent = message;
    });
  }
  copyFeedbackTimers.set(
    button,
    setTimeout(() => {
      button.removeAttribute("data-copied");
      button.removeAttribute("data-failed");
      if (tip) tip.textContent = "";
    }, 2200),
  );
}

export async function copyTextWithFeedback(text, button = null, successLabel = "Copied") {
  const clean = String(text || "").trim();
  if (!clean) return false;
  const ok = await writeClipboardRaw(clean);
  reportCopyStatus(button, ok, successLabel);
  return ok;
}
