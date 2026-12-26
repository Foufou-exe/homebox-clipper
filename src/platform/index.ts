/**
 * Platform layer (principle VI): the only import point for the browser API in src/.
 */
import { browser } from 'wxt/browser';

export { browser };

const pattern = (origin: string) => `${origin}/*`;

/** Must be called from a user gesture (click) in an extension page. Several origins: one prompt. */
export function requestOrigin(...origins: string[]): Promise<boolean> {
  return browser.permissions.request({ origins: origins.map(pattern) });
}

export function hasOrigin(origin: string): Promise<boolean> {
  return browser.permissions.contains({ origins: [pattern(origin)] });
}

export async function removeOrigin(...origins: string[]): Promise<void> {
  await browser.permissions.remove({ origins: origins.map(pattern) });
}
