import { useEffect, useState } from 'react';

/**
 * False until the page is interactive. A form submitted before then is sent by the browser itself,
 * which puts what was typed, passwords included, in the address bar and the server logs.
 */
export function useReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return ready;
}
