/* The sheets that are open, the newest last. No DOM here, so it can be tested on its own.
   An entry is { uid, type, ...what it is about, place }. `place` is where a sheet was left (scroll
   and focus) while another one is open on top of it. */
let made = 0;
export function push(stack, sheet, place) {
  const covered = stack.map((s, i) => (i === stack.length - 1 ? { ...s, place } : s));
  return [...covered, { ...sheet, uid: ++made }];
}
export const pop = (stack) => stack.slice(0, -1);
/* Back to the last sheet of this type, for a job that took several steps. */
export function popTo(stack, type) {
  const at = stack.findLastIndex((s) => s.type === type);
  return at < 0 || at === stack.length - 1 ? stack : stack.slice(0, at + 1);
}
/* Closes the first sheet that no longer makes sense, and every sheet opened from it. */
export function cut(stack, stands) {
  const at = stack.findIndex((s) => !stands(s));
  return at < 0 ? stack : stack.slice(0, at);
}
