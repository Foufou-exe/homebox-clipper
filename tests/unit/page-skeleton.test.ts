import { linkTemplate, shapeOf, skeletonOf } from '../../scripts/fixtures/page-skeleton';

// Markers are built here so that no secret scanner flags this file.
const NAME = ['Marqueur', 'ZZ1'].join('-');
const MAIL = ['zz1', 'exemple.invalid'].join('@');
const PHONE = '+33 6 00 00 00 99';
const STREET = '12 rue Marqueur';

const PAGE = `<html lang="fr"><head><title>${NAME}</title><script>var s="${NAME}"</script></head><body>
<div id="orderDetails" class="a-section" data-component="orderCard" data-token="${NAME}">
  <h1 role="heading">Commande de ${NAME}</h1>
  <span class="order-date">15 mars 2024</span>
  <p class="addr" title="${STREET}">${STREET} ${PHONE}</p>
  <input type="text" value="${MAIL}" alt="${NAME}" aria-label="${NAME}">
  <a class="p" href="https://www.shop.test/dp/B00ABC1234?ref=nav&tag=${NAME}#frag" title="${NAME}">Produit ${NAME}</a>
  <a href="/documents/download/abc123/invoice.pdf?sig=${NAME}">Facture</a>
  <img src="https://img.shop.test/images/I/${NAME}.jpg" alt="${NAME}">
  <div>texte direct<span>99,99 €</span></div>
</div><!-- ${NAME} --></body></html>`;

describe('page-skeleton: shapeOf', () => {
  it.each([
    ['Jean Dupont', 'Aaaa Aaaaaa'],
    ['99,99 €', '99,99 €'.replace(/\d/g, '9')],
    ['15 mars 2024', '99 aaaa 9999'],
    ['   ', '—'],
    ['Éléonore', 'Aaaaaaaa'],
  ])('%s -> %s', (text, shape) => expect(shapeOf(text)).toBe(shape));

  it('truncates long texts', () => {
    expect(shapeOf('a'.repeat(100)).length).toBe(41);
  });
});

describe('page-skeleton: linkTemplate', () => {
  it.each([
    ['https://www.shop.test/dp/B00ABC1234?ref=nav&tag=zz#f', 'abs /dp/{id}?ref&tag'],
    ['/documents/download/abc123/invoice.pdf?sig=zz', '/documents/download/{id}/invoice.pdf?sig'],
    ['#top', '#'],
    ['', '#'],
    ['mailto:x', 'mailto:'],
  ])('%s -> %s', (href, tpl) => expect(linkTemplate(href)).toBe(tpl));
});

describe('page-skeleton: skeletonOf', () => {
  const { text, elements, texts } = skeletonOf(PAGE);

  it('keeps tags, classes, ids, safe data-*, role and type', () => {
    expect(text).toContain('div.a-section#orderDetails [data-component=orderCard]');
    expect(text).toContain('h1 [role=heading]');
    expect(text).toContain('input [type=text] —');
    expect(text).toContain('span.order-date "99 aaaa 9999"');
  });

  it('turns links into templates and images into host + path', () => {
    expect(text).toContain('a.p → abs /dp/{id}?ref&tag "Aaaaaaa Aaaaaaaa-AA9"');
    expect(text).toContain('→ /documents/download/{id}/invoice.pdf?sig');
    expect(text).toContain('img → host=img.shop.test abs /images/{id}/{id}');
  });

  it('shows the shape of an unsafe data-* value and of mixed text', () => {
    expect(text).toContain('[data-token~Aaaaaaaa-AA9]');
    expect(text).toContain('"aaaaa aaaaaa"');
  });

  it('contains no real text, no attribute value, no comment, no head content', () => {
    for (const marker of [
      NAME,
      'Marqueur',
      'ZZ1',
      'zz1',
      MAIL,
      PHONE,
      STREET,
      'rue',
      'Jean',
      'mars',
      'shop.test/dp',
      'B00ABC1234',
      'sig=',
      '#frag',
    ]) {
      expect(text).not.toContain(marker);
    }
    expect(text).not.toContain('var s');
  });

  it('counts elements and texts, honours root and max depth', () => {
    expect(elements).toBeGreaterThan(5);
    expect(texts).toBeGreaterThan(3);
    expect(skeletonOf(PAGE, { root: '.order-date' }).text.trim()).toBe(
      'span.order-date "99 aaaa 9999"',
    );
    expect(skeletonOf(PAGE, { maxDepth: 0 }).text).toContain('…');
  });
});

describe('page-skeleton: declarative shadow roots', () => {
  it('shows the content of a serialized shadow root', () => {
    const html =
      '<body><div id="host"><template shadowrootmode="open"><span class="in-shadow">Aaa</span></template></div></body>';
    expect(skeletonOf(html).text).toContain('span.in-shadow "Aaa"');
  });
});
