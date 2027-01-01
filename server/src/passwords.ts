import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { Refused } from './refused.ts';

const MINUTE = 60_000;
export const SHORTEST = 8;

// One of OWASP's recommended settings. It needs 16 MB at a time, so several people can sign in at once on a NAS.
const COST = { N: 2 ** 14, r: 8, p: 5 };
const LENGTH = 32;

const scramble = (password: string, salt: Buffer, { N, r, p }: typeof COST) =>
  new Promise<Buffer>((resolve, reject) =>
    // Two keyboards can type the same letter in different ways, so they're made alike first.
    scrypt(password.normalize('NFKC'), salt, LENGTH, { N, r, p, maxmem: 64 * 1024 * 1024 }, (error, key) =>
      error ? reject(error) : resolve(key),
    ),
  );

/** What's kept instead of the password. The settings are in it, so they can be raised later. */
export async function hashPassword(password: string): Promise<string> {
  if (password.length < SHORTEST) throw new Refused(422, `A password needs at least ${SHORTEST} characters.`);
  const salt = randomBytes(16);
  const key = await scramble(password, salt, COST);
  return ['scrypt', COST.N, COST.r, COST.p, salt.toString('hex'), key.toString('hex')].join('$');
}

const nobodys = hashPassword(randomBytes(16).toString('hex'));

/** Without a saved password it still does the work, so how long it takes says nothing about who plays here. */
export async function passwordMatches(password: string, saved: string | null | undefined): Promise<boolean> {
  const [, N, r, p, salt, key] = (saved ?? (await nobodys)).split('$');
  const made = await scramble(password, Buffer.from(salt!, 'hex'), { N: Number(N), r: Number(r), p: Number(p) });
  return timingSafeEqual(made, Buffer.from(key!, 'hex')) && Boolean(saved);
}

/**
 * Limits wrong guesses: a few for one person from one address, and more from one address over everyone. Other
 * addresses aren't affected, so a stranger can't lock a player out. It's kept in memory, so a restart clears it.
 */
export class Guesses {
  private readonly tries = new Map<string, number[]>();
  private readonly perPerson = { most: 5, within: 10 * MINUTE };
  private readonly perAddress = { most: 20, within: 15 * MINUTE };

  private recent(key: string, within: number): number[] {
    const times = (this.tries.get(key) ?? []).filter((time) => Date.now() - time < within);
    if (times.length) this.tries.set(key, times);
    else this.tries.delete(key);
    return times;
  }

  /**
   * Counts a guess before it's checked, so sending many at once doesn't get round the limit. Call
   * `right` if it was right, or `undo` if it wasn't a guess after all.
   */
  take(address: string, who: string): { right: () => void; undo: () => void } {
    // Forgets quiet addresses, so this can't grow forever.
    if (this.tries.size > 1000) for (const key of [...this.tries.keys()]) this.recent(key, this.perAddress.within);
    const person = `${address} ${who.trim().toLowerCase()}`;
    const limits = [
      { key: person, ...this.perPerson },
      { key: address, ...this.perAddress },
    ];
    for (const { key, most, within } of limits) {
      const times = this.recent(key, within);
      if (times.length < most) continue;
      const minutes = Math.ceil((times.at(-most)! + within - Date.now()) / MINUTE);
      throw new Refused(429, `Too many wrong tries. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`);
    }
    const now = Date.now();
    for (const { key } of limits) this.tries.set(key, [...(this.tries.get(key) ?? []), now]);
    // Only this guess. Earlier wrong ones still count, so one known password can't be used to keep guessing others.
    const forget = (key: string) => {
      const times = this.tries.get(key) ?? [];
      const mine = times.indexOf(now);
      if (mine >= 0) this.tries.set(key, times.toSpliced(mine, 1));
    };
    return {
      right: () => {
        this.tries.delete(person);
        forget(address);
      },
      undo: () => limits.forEach(({ key }) => forget(key)),
    };
  }
}
