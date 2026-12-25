import { extractPage } from '@/content/merchants/extract-all';
import { amazonFr, loadFixture } from './fixtures';

const noNetwork = vi.fn(async () => new Response('', { status: 404 }));

describe('extractPage on a merchant that reads one order per page', () => {
  it('answers that order, with its resolved documents', async () => {
    const { doc, url } = loadFixture('order-single-item-invoice.html');
    const found = await extractPage(amazonFr(), doc, url, noNetwork);
    expect(found).toEqual(amazonFr().extract(doc, url));
  });

  it('keeps the documents of the page when their resolution fails', async () => {
    const { doc, url } = loadFixture('order-single-item-invoice.html');
    const merchant = {
      ...amazonFr(),
      resolveDocuments: () => Promise.reject(new Error('menu unavailable')),
    };
    const found = await extractPage(merchant, doc, url, noNetwork);
    expect(found).toMatchObject({ documents: amazonFr().extract(doc, url).documents });
    expect(amazonFr().extract(doc, url).documents).not.toHaveLength(0);
  });
});
