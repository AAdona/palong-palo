import { flushSync } from 'react-dom';

/* Changes the theme. The new one opens outward from the button that was tapped, or fades in on phones that
   cannot do that. Nothing moves when the phone asks for less motion, or when both themes look the same on it. */
const OPEN = 400;
const root = document.documentElement;
const phone = (wish) => matchMedia('(prefers-' + wish + ')').matches;
const looksLight = (theme) => theme === 'light' || (theme === 'system' && phone('color-scheme: light'));
// The last choice. The page follows a moment later, so the next tap and every change below start from this.
let wanted = root.dataset.theme,
  opening,
  caught,
  fading;
export const nextTheme = () => ({ dark: 'light', light: 'system', system: 'dark' })[wanted];

/* `apply` tells the app, whose own buttons show the choice. */
export function switchTheme(value, button, apply) {
  const same = looksLight(wanted) === looksLight(value);
  wanted = value;
  const change = () => {
    root.dataset.theme = wanted;
    flushSync(() => apply(wanted));
  };
  if (same || phone('reduced-motion: reduce')) return change();
  if (!document.startViewTransition) {
    root.classList.add('fading');
    change();
    clearTimeout(fading);
    // Longer than the fade takes: a slow phone starts it late.
    fading = setTimeout(() => root.classList.remove('fading'), 600);
    return;
  }
  const { x, y, width, height } = (button ?? root).getBoundingClientRect(),
    left = x + width / 2,
    top = y + height / 2,
    // To the farthest corner, also of the part of the page that shows behind the browser's own bars.
    far = Math.hypot(
      Math.max(left, innerWidth - left),
      Math.max(top, Math.max(innerHeight, outerHeight) - top),
    );
  const mine = (opening = document.startViewTransition(() => {
    // Without the small fades that buttons have of their own: inside the circle they would lag behind.
    root.classList.add('at-once');
    change();
    document.body.getBoundingClientRect();
    root.classList.remove('at-once');
  }));
  mine.ready.then(
    () => {
      // The browser animates pictures of the page. On some phones those start behind the address bar: `corner`
      // tells where on them the page itself begins.
      const { e, f } = new DOMMatrix(getComputedStyle(root, '::view-transition-group(corner)').transform);
      root.animate(
        { clipPath: [0, far].map((r) => `circle(${r}px at ${left + e}px ${top + f}px)`) },
        {
          duration: OPEN,
          easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
          fill: 'forwards',
          pseudoElement: '::view-transition-new(root)',
        },
      );
    },
    () => {}, // A newer tap ended it. The change itself is made all the same.
  );
  mine.finished.finally(() => {
    if (opening === mine) opening = null;
  });
}

/* No button feels a tap while those pictures are shown. So a tap ends the animation, and is passed on to what
   is under the finger. */
document.addEventListener(
  'pointerdown',
  () => {
    caught = opening;
    opening?.skipTransition();
  },
  true,
);
document.addEventListener(
  'click',
  (tap) => {
    if (!caught || tap.target !== root) return;
    caught = null;
    tap.stopImmediatePropagation();
    const { clientX, clientY, detail } = tap;
    document
      .elementFromPoint(clientX, clientY)
      ?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX, clientY, detail }));
  },
  true,
);
