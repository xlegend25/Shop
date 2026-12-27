import { readPref, savePref } from './apply';

export function Preferences() {
  return (
    <div className="no-print mt-6 flex items-center gap-3 border-t pt-3" translate="no">
      <select className="rounded border p-2" aria-label="Language" defaultValue={readPref('lang') || 'en'}
        onChange={(e) => { savePref('lang', e.target.value); location.reload(); }}>
        <option value="en">English</option><option value="hi">हिन्दी</option><option value="gu">ગુજરાતી</option></select>
      <label><input type="checkbox" defaultChecked={readPref('theme') === 'dark'} onChange={(e) => {
        savePref('theme', e.target.checked ? 'dark' : 'light');
        document.documentElement.classList.toggle('dark', e.target.checked);
      }} /> Dark theme</label>
    </div>
  );
}
