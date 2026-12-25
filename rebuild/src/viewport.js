/* Phones slide the keyboard over the page without changing its size. While someone types, these tell the
   styles which part of the screen is left: --top is where it starts and --high is how tall it is. */
const root = document.documentElement;
const typing = () =>
  document.activeElement?.matches('textarea, input:not([type="range"], [type="checkbox"], [type="file"])');

function fit() {
  const view = window.visualViewport;
  // Zoomed in with two fingers, what is visible is the user's own choice.
  if (!typing() || view.scale > 1.02) {
    root.style.removeProperty('--top');
    root.style.removeProperty('--high');
    // An iPhone can leave the page moved up after the keyboard has gone.
    if (window.scrollY) window.scrollTo(0, 0);
    return;
  }
  const high = Math.floor(view.height) + 'px';
  root.style.setProperty('--top', Math.round(view.offsetTop) + 'px');
  if (root.style.getPropertyValue('--high') === high) return;
  root.style.setProperty('--high', high);
  document.activeElement.scrollIntoView({ block: 'nearest' });
}

export function watchKeyboard() {
  if (!window.visualViewport) return;
  for (const name of ['resize', 'scroll']) window.visualViewport.addEventListener(name, fit);
  // Going from one field to the next is a focusout and a focusin: only the result counts.
  for (const name of ['focusin', 'focusout'])
    document.addEventListener(name, () => requestAnimationFrame(fit));
}
