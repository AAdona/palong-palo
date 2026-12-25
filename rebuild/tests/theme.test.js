import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (file) => readFileSync(new URL('../src/' + file, import.meta.url), 'utf8').replace(/\r/g, '');
const css = read('style.css');
/* The custom properties of the first rule that starts with `head`. */
function tokens(head) {
  const at = css.indexOf(head);
  assert.ok(at >= 0, 'no rule ' + head);
  const body = css.slice(at + head.length, css.indexOf('}', at));
  return Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}
const dark = tokens(':root {'),
  light = tokens(":root[data-theme='light'] {"),
  system = tokens(":root[data-theme='system'] {");
const themes = { dark, light: { ...dark, ...light } };

/* WCAG contrast between two tokens of a theme, or a token mixed over another: 'accent 10% surface'. */
function rgb(theme, name) {
  const mix = name.match(/^(\S+) (\d+)% (\S+)$/);
  if (mix) {
    const [top, under] = [rgb(theme, mix[1]), rgb(theme, mix[3])];
    return top.map((v, i) => (v * mix[2] + under[i] * (100 - mix[2])) / 100);
  }
  let value = theme['--' + name];
  while (/^var\(/.test(value)) value = theme[value.slice(4, -1)];
  const hex = value?.match(/^#([\da-f]{6})$/i);
  assert.ok(hex, name + ' is not a plain colour: ' + value);
  return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16));
}
const lum = (c) =>
  c.map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
function contrast(theme, a, b) {
  const [x, y] = [lum(rgb(theme, a)), lum(rgb(theme, b))].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

test('Light, and System on a light phone, have exactly the same colours', () => {
  assert.deepEqual(system, light);
});
test('text is readable in both themes', () => {
  const pairs = [
    ...['bg', 'surface', 'inner', 'selected', 'court-next', 'header'].map((on) => ['text', on]),
    ...['bg', 'surface', 'inner', 'header'].map((on) => ['muted', on]),
    ...['bg', 'surface', 'inner', 'selected', 'accent 10% surface', 'accent 10% bg'].map((on) => ['accent', on]),
    ['on-fill', 'fill'],
    ['on-fill', 'fill-hover'],
    ['live-a', 'court'],
    ['live-b', 'court'],
    ['live-mine', 'court'],
    ['cool', 'court-next'],
    ['hot', 'bg'],
    ['hot', 'surface'],
    ['hot', 'hot 14% surface'],
    ['error', 'surface'],
  ];
  for (const [name, theme] of Object.entries(themes))
    for (const [a, b] of pairs) {
      const c = contrast(theme, a, b);
      assert.ok(c >= 4.5, `${name}: ${a} on ${b} is only ${c.toFixed(2)}`);
    }
});
test('controls and focus rings stand out in light mode', () => {
  const pairs = [
    ['fill', 'surface'],
    ['fill', 'bg'],
    ['fill', 'selected'],
    ['edge', 'surface'],
    ['off', 'surface'],
    ['thumb', 'fill'],
    ['rim', 'surface'],
    ['accent', 'bg'],
    ['live-a', 'court'],
  ];
  for (const [a, b] of pairs) {
    const c = contrast(themes.light, a, b);
    assert.ok(c >= 3, `${a} on ${b} is only ${c.toFixed(2)}`);
  }
});
test('light mode has no lime of its own, and rules use the theme colour instead of lime', () => {
  const neon = (hex) => {
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(1 + i, 3 + i), 16));
    return g > 190 && g >= r && r > 130 && b < 130;
  };
  for (const [name, value] of Object.entries(light))
    assert.ok(!/lime/.test(value) && !(value.match(/#[\da-f]{6}/gi) ?? []).some(neon), name + ' is lime');
  const rules = css.slice(css.indexOf('body {')),
    // The launch and the full-screen reveal are dark in every theme.
    always = /^\.(launch|reveal|l-|rv-)/;
  for (const [, head, body] of rules.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (always.test(head.trim().split('\n').at(-1).trim())) continue;
    assert.ok(!/var\(--(on-)?lime\)/.test(body), head.trim() + ' uses lime directly');
    assert.ok(!(body.match(/#[\da-f]{6}/gi) ?? []).some(neon), head.trim() + ' has a lime colour');
  }
});
