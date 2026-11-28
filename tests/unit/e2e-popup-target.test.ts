import { describe, expect, it } from 'vitest';
import type { TargetInfo } from '../../e2e/lib/cdp';
import { alreadyOpen, findPopup, popupUrlPrefix } from '../../e2e/lib/popup-target';

const EXT = 'abcdefghijklmnopabcdefghijklmnop';
const POPUP: TargetInfo = {
  targetId: 'P1',
  type: 'page',
  title: 'HomeBox Clipper',
  url: `${popupUrlPrefix(EXT)}`,
};
const TARGETS: TargetInfo[] = [
  {
    targetId: 'T1',
    type: 'tab',
    title: 'Commande',
    url: 'https://www.amazon.fr/gp/your-account/order-details?orderID=999-0000000-0000021',
  },
  { targetId: 'X', type: 'page', title: 'Options', url: `chrome-extension://${EXT}/options.html` },
  POPUP,
];

describe('e2e/lib/popup-target', () => {
  it('trouve la cible popup de l’extension, et seulement elle', () => {
    expect(findPopup(TARGETS, EXT)).toBe(POPUP);
    expect(findPopup(TARGETS, 'ponmlkjihgfedcbaponmlkjihgfedcba')).toBeUndefined();
    expect(findPopup(TARGETS.slice(0, 2), EXT)).toBeUndefined();
  });

  it('popup déjà ouvert sur l’onglet demandé : succès, en nommant l’onglet', () => {
    const state = alreadyOpen(
      POPUP,
      { popupTargetId: 'P1', tabUrl: TARGETS[0]!.url },
      'order-details',
    );
    expect(state).toEqual({
      sameTab: true,
      message: `popup already open on the tab ${TARGETS[0]!.url}`,
    });
  });

  it('popup ouvert sur un autre onglet ou un onglet inconnu : refus, fermer d’abord', () => {
    const other = alreadyOpen(
      POPUP,
      { popupTargetId: 'P1', tabUrl: `chrome-extension://${EXT}/options.html` },
      'order-details',
    );
    expect(other.sameTab).toBe(false);
    expect(other.message).toMatch(
      /another tab \(chrome-extension:.*options\.html\).*popup\.ts close/,
    );
    expect(alreadyOpen(POPUP, undefined, 'order-details')).toMatchObject({
      sameTab: false,
      message: expect.stringMatching(/unknown tab/),
    });
    // A record of a previous popup (other target id) is not trusted.
    expect(
      alreadyOpen(POPUP, { popupTargetId: 'OLD', tabUrl: TARGETS[0]!.url }, 'order-details')
        .sameTab,
    ).toBe(false);
  });
});
