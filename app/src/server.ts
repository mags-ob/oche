import type { Me } from '@oche/rules';
import { useEffect, useState } from 'react';
import { thisDevice } from './store.ts';

/** Dropped Wi-Fi can leave a request hanging instead of failing. */
export const patience = () => AbortSignal.timeout(10_000);

export const authorization = () => {
  const { id, secret } = thisDevice();
  return { authorization: `Device ${id}.${secret}` };
};

/** The server says this device isn't signed in. */
export class SignedOut extends Error {}

/** What the server says about this device. */
export interface Whoami {
  me: Me | null;
  /** Whether there's a manager yet. */
  isSetUp: boolean;
  sendsEmail: boolean;
}

export async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { headers: authorization(), signal: patience() });
  if (response.status === 401) throw new SignedOut();
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return (await response.json()) as T;
}

export interface Answer {
  done: boolean;
  message: string;
}

/** Asks the server to change something. The message says what happened, or why it didn't. */
export async function ask<T = object>(
  method: 'POST' | 'PUT',
  url: string,
  body?: object,
): Promise<Answer & Partial<T>> {
  try {
    const response = await fetch(url, {
      method,
      headers: { ...authorization(), ...(body && { 'content-type': 'application/json' }) },
      ...(body && { body: JSON.stringify(body) }),
      signal: patience(),
    });
    const answer = (await response.json()) as Partial<T> & { message?: string; error?: string };
    const message = answer.message ?? answer.error ?? (response.ok ? '' : 'Something went wrong on the server.');
    return { ...answer, done: response.ok, message };
  } catch {
    return {
      done: false,
      message: "Can't reach the server, so nothing was changed. Try again when it's back.",
    } as Answer & Partial<T>;
  }
}

/** Something from the server, fetched again whenever the version changes. */
export function useFetched<T>(url: string | undefined, version: number): { data?: T; failed: boolean } {
  const [result, setResult] = useState<{ url?: string; data?: T; failed: boolean }>({ failed: false });
  useEffect(() => {
    if (!url) return;
    let current = true;
    // Several changes can arrive close together, so wait a moment and fetch once.
    const wait = setTimeout(
      () =>
        void getJson<T>(url).then(
          (data) => current && setResult({ url, data, failed: false }),
          () => current && setResult((before) => ({ ...(before.url === url && before), url, failed: true })),
        ),
      50,
    );
    return () => {
      current = false;
      clearTimeout(wait);
    };
  }, [url, version]);
  return result.url === url ? result : { failed: false };
}
