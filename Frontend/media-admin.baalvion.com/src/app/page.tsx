'use client';

import { useEffect, useState } from 'react';
import { logout, restoreSession } from '@/lib/api';
import { Console } from './Console';
import { Login } from './Login';

export default function AdminPage() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  useEffect(() => {
    restoreSession().then(setSignedIn);
  }, []);

  if (signedIn === null) return <p className="login" role="status">Loading…</p>;
  if (!signedIn) return <Login onSignedIn={() => setSignedIn(true)} />;
  return <Console onSignOut={() => logout().finally(() => setSignedIn(false))} />;
}
