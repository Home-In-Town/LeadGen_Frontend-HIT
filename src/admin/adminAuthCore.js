import { createContext, useContext } from 'react';

export const AdminAuthCtx = createContext(null);

export function useAdminAuth() {
  const v = useContext(AdminAuthCtx);
  if (!v) throw new Error('useAdminAuth must be used inside AdminAuthProvider');
  return v;
}
