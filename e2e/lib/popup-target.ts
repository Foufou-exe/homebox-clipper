/**
 * Popup target of the extension and the tab it was opened on (spec 029, R3, R4). Pure logic, tested by
 * tests/unit/e2e-popup-target.test.ts.
 */
import type { TargetInfo } from './cdp';

/** Where the popup was opened by `popup.ts open` (written to e2e/.state/popup-open.json, no secret). */
export interface PopupOpening {
  popupTargetId: string;
  tabUrl: string;
}

export function popupUrlPrefix(extensionId: string): string {
  return `chrome-extension://${extensionId}/popup.html`;
}

/** The open popup of the extension, if any (a `page` target on its popup.html). */
export function findPopup(targets: TargetInfo[], extensionId: string): TargetInfo | undefined {
  return targets.find((t) => t.type === 'page' && t.url.startsWith(popupUrlPrefix(extensionId)));
}

export type AlreadyOpen = { sameTab: true; message: string } | { sameTab: false; message: string };

/**
 * `open` while a popup is already open: says on which tab it is. The same tab (its URL contains the requested text)
 * is a success; another or an unknown tab is refused, the popup must be closed first (`popup.ts close`).
 */
export function alreadyOpen(
  popup: TargetInfo,
  opening: PopupOpening | undefined,
  requested: string,
): AlreadyOpen {
  const known = opening?.popupTargetId === popup.targetId ? opening.tabUrl : undefined;
  if (known === undefined) {
    return {
      sameTab: false,
      message: 'a popup is already open on an unknown tab: run `popup.ts close`, then `open` again',
    };
  }
  if (known.includes(requested))
    return { sameTab: true, message: `popup already open on the tab ${known}` };
  return {
    sameTab: false,
    message: `a popup is already open on another tab (${known}): run \`popup.ts close\`, then \`open\` again`,
  };
}
