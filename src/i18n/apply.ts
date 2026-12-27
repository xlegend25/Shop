import { translate, type Lang } from './translate';

export function readPref(key: string): string {
  try { return localStorage.getItem(key) ?? ''; } catch { return ''; }
}
export function savePref(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* storage unavailable */ }
}

/** Translates fixed labels on screen, including ones React renders later. */
export function startPreferences() {
  document.documentElement.classList.toggle('dark', readPref('theme') === 'dark');
  const lang = readPref('lang') as Lang;
  if (lang !== 'hi' && lang !== 'gu') return;
  document.documentElement.lang = lang;
  const apply = (node: Node) => {
    if (node instanceof Text) {
      const next = translate(node.data, lang);
      if (next !== node.data) node.data = next;
      return;
    }
    if (node instanceof HTMLInputElement) node.placeholder = translate(node.placeholder, lang);
    node.childNodes.forEach(apply);
  };
  new MutationObserver((changes) => changes.forEach((c) => (c.type === 'characterData' ? apply(c.target) : c.addedNodes.forEach(apply))))
    .observe(document.body, { subtree: true, childList: true, characterData: true });
  apply(document.body);
}
