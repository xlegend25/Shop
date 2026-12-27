import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';

const labels: Record<string, string> = { bill: 'Create bill', discount: 'Apply discount', edit_price: 'Edit selling price',
  view_cost: 'View purchase price', view_profit: 'View profit', view_supplier: 'View supplier', add_stock: 'Add stock',
  return: 'Return product', exchange: 'Exchange product', view_reports: 'View reports', print: 'Print bill' };
type Member = { user_id: string; email: string | null; active: boolean; perms: string[] };

export function Staff() {
  const { db } = useAuth();
  const [list, setList] = useState<Member[]>([]);
  const [message, setMessage] = useState('');
  const load = () => db.from('profiles').select('user_id, email, active, perms').eq('role', 'staff')
    .then(({ data, error }) => { if (error) setMessage(error.message); else setList(data as Member[]); });
  useEffect(() => { void load(); }, [db]);
  async function save(id: string, patch: Partial<Member>) {
    const { error } = await db.from('profiles').update(patch).eq('user_id', id);
    setMessage(error ? error.message : 'Saved.');
    await load();
  }
  return (
    <section className="space-y-3">
      <p role="status">{message}</p>
      {!list.length && <p>No staff accounts yet. Create the user in Supabase Authentication.</p>}
      {list.map((m) => (
        <fieldset key={m.user_id} className="rounded border p-2">
          <legend>{m.email}</legend>
          <label className="block font-semibold"><input type="checkbox" checked={m.active} onChange={(e) => save(m.user_id, { active: e.target.checked })} /> Account active</label>
          {Object.entries(labels).map(([key, label]) => (
            <label key={key} className="block"><input type="checkbox" checked={m.perms.includes(key)}
              onChange={(e) => save(m.user_id, { perms: e.target.checked ? [...m.perms, key] : m.perms.filter((p) => p !== key) })} /> {label}</label>
          ))}
        </fieldset>
      ))}
    </section>
  );
}
