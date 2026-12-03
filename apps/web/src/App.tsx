import { groupThousands } from '@thumbsy/core';
import {
  statusPath,
  statusResponse,
  type StatusResponse,
} from '@thumbsy/contract';
import { useEffect, useState } from 'react';

type Status =
  | { state: 'loading' }
  | { state: 'ready'; status: StatusResponse }
  | { state: 'failed' };

async function fetchStatus(signal: AbortSignal): Promise<StatusResponse> {
  const response = await fetch(statusPath, { signal });
  if (!response.ok) {
    throw new Error(`The server answered ${response.status}`);
  }
  return statusResponse.parse(await response.json());
}

/** Placeholder page until the first journey exists. */
export function App() {
  const [status, setStatus] = useState<Status>({ state: 'loading' });

  useEffect(() => {
    const controller = new AbortController();
    fetchStatus(controller.signal).then(
      (status) => setStatus({ state: 'ready', status }),
      () => {
        if (!controller.signal.aborted) setStatus({ state: 'failed' });
      },
    );
    return () => controller.abort();
  }, []);

  return (
    <main>
      <h1>Thumbsy</h1>
      {status.state === 'loading' && <p>Asking the server…</p>}
      {status.state === 'ready' && (
        <p>
          MariaDB {status.status.databaseVersion} has been up for{' '}
          {groupThousands(status.status.databaseUptimeSeconds)} seconds.
        </p>
      )}
      {status.state === 'failed' && <p>The server could not be reached.</p>}
    </main>
  );
}
