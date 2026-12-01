'use client';

import { useEffect, useState } from 'react';

// Shown once, where "Delete my data" lands. Read after mount so the home page stays static.
export function ErasedNotice() {
  const [show, setShow] = useState(false);
  useEffect(() => { setShow(new URLSearchParams(window.location.search).get('erased') === '1'); }, []);
  if (!show) return null;
  return (
    <div role="status" className="border-b border-ok/30 bg-ok/10 px-5 py-4 text-center text-sm sm:px-8">
      Your Baalvion AI data has been deleted and you are signed out. Your Baalvion sign-in still works for other Baalvion products.
    </div>
  );
}
