export type Profile = { role: 'owner' | 'staff'; active: boolean; perms?: string[] };
export const can = (p: Profile | null, perm: string) => !!p?.active && (p.role === 'owner' || !!p.perms?.includes(perm));
export type Access = 'login' | 'inactive' | 'forbidden' | 'allow';

export function decideAccess(signedIn: boolean, profile: Profile | null, ownerOnly = false): Access {
  if (!signedIn) return 'login';
  if (!profile?.active) return 'inactive';
  if (ownerOnly && profile.role !== 'owner') return 'forbidden';
  return 'allow';
}

export const passwordError = (p: string) => (p.length < 8 ? 'Password must be at least 8 characters' : null);
