import { useEffect, useState } from 'react';

const MESSAGES = {
  checking: 'Connecting to the server…',
  up: 'Connected to the server.',
  down: "Can't reach the server. Check that it's running, then reload.",
};

export function App() {
  const [status, setStatus] = useState<keyof typeof MESSAGES>('checking');

  useEffect(() => {
    const stop = new AbortController();
    fetch('/api/health', { signal: stop.signal })
      .then((response) => setStatus(response.ok ? 'up' : 'down'))
      .catch(() => stop.signal.aborted || setStatus('down'));
    return () => stop.abort();
  }, []);

  return (
    <main>
      <h1>Oche</h1>
      <p role="status">{MESSAGES[status]}</p>
    </main>
  );
}
