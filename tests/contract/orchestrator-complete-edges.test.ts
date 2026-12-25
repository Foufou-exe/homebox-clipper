import { fail, ok } from '@/shared/errors';
import type { OrderFieldValue } from '@/shared/types';
import {
  ITEM_ID,
  NUMBER,
  completeDraft,
  completionSetup,
  existing,
  firstOf,
} from './completion-harness';

/**
 * Completion of an existing item (spec 021), edge cases of the run: a photo that cannot be fetched, and a resume that
 * only has the order fields left. Fixed, fictitious values only.
 */

const TAGS = [
  { id: 't-bureau', name: 'Bureau' },
  { id: 't-amazon', name: 'Amazon' },
];
const GET = `GET /entities/${ITEM_ID}`;
const PUT = `PUT /entities/${ITEM_ID}`;
const ATTACH = `POST /entities/${ITEM_ID}/attachments`;
const orderFields: OrderFieldValue[] = [
  { role: 'orderNumber', name: 'Order number', value: NUMBER },
];

describe('completion: photo that cannot be fetched', () => {
  it('the photo step fails with its own error, no photo is sent, the rest of the completion goes on', async () => {
    const { orchestrator, calls, uploads } = completionSetup({
      items: [existing()],
      tags: TAGS,
      photo: fail('PHOTO_UNAVAILABLE'),
    });
    const p = firstOf(
      await orchestrator.startImport(5, [completeDraft(['photo', 'purchasePrice'])], []),
    );
    expect(calls).toEqual([GET, PUT]);
    expect(calls).not.toContain(ATTACH);
    expect(uploads).toHaveLength(0);
    expect(p.steps.photo).toBe('failed');
    expect(p.photoError).toBe('PHOTO_UNAVAILABLE');
    expect(p.steps.update).toBe('done');
    expect(p.status).toBe('partial');
  });
});

describe('completion: resume with only the order fields left', () => {
  it('purchase data already written is never computed again (nothing reported as "filled meanwhile")', async () => {
    const { orchestrator, items, puts } = completionSetup({
      items: [existing()],
      tags: TAGS,
      // The read-back right after the PUT shows a stale item: the order field is reported as not written.
      get: [null, ok(existing())],
    });
    const first = firstOf(
      await orchestrator.startImport(
        5,
        [completeDraft(['purchasePrice', 'field:orderNumber'], { orderFields })],
        [],
      ),
    );
    expect(first.steps.update).toBe('done');
    expect(first.steps.orderFields).toBe('failed');
    expect(items.get(ITEM_ID)!.purchasePrice).toBe(99.99);

    const retried = await orchestrator.retryImport(first.id);
    expect(retried.ok && retried.value.steps.orderFields).toBe('done');
    expect(retried.ok && retried.value.completion?.skipped).not.toContain('purchasePrice');
    // The field was in fact written by the first PUT: the resume only confirms it, no second PUT.
    expect(puts).toHaveLength(1);
    expect(items.get(ITEM_ID)!.purchasePrice).toBe(99.99);
  });
});
