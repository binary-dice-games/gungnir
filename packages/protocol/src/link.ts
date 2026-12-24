// MIT License © 2026 Binary Dice Games
/** @file The link in the QR code, and the safety code (spec/01_core_features/DESIGN.md section 6.1). */
import { isToken } from '@gungnir/collab-session';
import online from './online.json';

/** Wire protocol id; changes only on incompatible changes. */
export const PROTOCOL = online.protocol;

/** What the online way uses: the public phone page, and the trackers that introduce the two sides. */
export interface Online {
  page: string;
  trackers: string[];
}

/** The page of this protocol, so that an app always meets a page that understands it. */
export const ONLINE: Online = {
  page: `${online.page}v${online.protocol.split('/')[1]}/`,
  trackers: online.trackers,
};

/** Where the phone page posts its offer, on the local server. */
export const OFFER_PATH = '/offer';

/** The link of a room: `base` with the token in the fragment, which is not sent to web servers. */
export function phoneLink(base: string, token: string): string {
  return `${base}#gungnir=${token}`;
}

/** The token of a link's fragment (`#gungnir=...`), or null. */
export function tokenOf(fragment: string): string | null {
  const token = /^#?gungnir=([A-Za-z0-9_-]+)$/.exec(fragment)?.[1];
  return token !== undefined && isToken(token) ? token : null;
}

/**
 * Six digits, `"482 913"`, from the two DTLS fingerprints of a connection, in any order: both ends
 * compute the same, and someone in the middle cannot give both the same.
 * @throws {Error} when a fingerprint is empty
 */
export async function safetyCode(a: string, b: string): Promise<string> {
  if (!a || !b) {
    throw new Error('a safety code needs both fingerprints');
  }
  const [x, y] = [a.toUpperCase(), b.toUpperCase()].sort();
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`gungnir-safety-code\n${x}\n${y}`),
  );
  const digits = String(new DataView(digest).getUint32(0) % 1_000_000).padStart(6, '0');
  return `${digits.slice(0, 3)} ${digits.slice(3)}`;
}

/**
 * What to call a phone or tablet in a question, from its user agent and whether it has a touch
 * screen. A hint only. Its own results stay as they are, so the computer can clean a name with it.
 */
export function deviceName(userAgent: string, touch = false): string {
  if (/iPhone/.test(userAgent)) {
    return 'iPhone';
  }
  // Tablets like to say that they are computers.
  if (/iPad/.test(userAgent) || (touch && /Macintosh/.test(userAgent))) {
    return 'iPad';
  }
  if (/Android/.test(userAgent)) {
    return /Mobile|phone/.test(userAgent) ? 'Android phone' : 'Android tablet';
  }
  return touch && /Linux/.test(userAgent) ? 'Android tablet' : 'device';
}
