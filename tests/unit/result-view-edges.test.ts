import { flushPromises, mount } from '@vue/test-utils';
import { ok } from '@/shared/errors';
import { send } from '@/shared/messages';
import type { DocumentRef, InstanceView, PendingImport } from '@/shared/types';
import DocumentPicker from '@/ui/components/DocumentPicker.vue';
import { DOCUMENT_KIND_KEYS } from '@/ui/document-kind-keys';
import RecoveryView from '@/ui/popup/RecoveryView.vue';
import ResultView from '@/ui/popup/ResultView.vue';
import { draft } from '../contract/orchestrator-harness';
import { loadCatalog, makeGetMessage } from './i18n-harness';

/** Result and resume screens with incomplete or unexpected import states. Fictitious values only. */
vi.mock('@/shared/messages', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/messages')>()),
  send: vi.fn(),
}));

const tr = makeGetMessage(loadCatalog('fr'));

const inst = (id: string, name: string): InstanceView => ({
  id,
  name,
  baseUrl: `https://${id}.example.com`,
  maskedKey: 'hb_••••xxxx',
  lastCheck: null,
  keyState: 'ready',
});
/** A kind written by another version of the extension. */
const unknownDoc: DocumentRef = {
  id: 'manual-1',
  origin: 'manual',
  kind: 'receipt' as DocumentRef['kind'],
  label: 'recu-fictif.pdf',
};
const pending = (over: Partial<PendingImport> = {}): PendingImport => ({
  id: 'p1',
  instanceId: 'inst-a',
  tabId: 1,
  pageUrl: null,
  draft: draft({ documents: [unknownDoc] }),
  entityId: 'e1',
  // No `photo` step: state persisted by a version without photos.
  steps: { create: 'done', update: 'done', attachments: {} } as PendingImport['steps'],
  attachmentFallbacks: ['manual-1', 'removed-doc'],
  photoError: null,
  photoAttempted: false,
  status: 'failed',
  error: 'ATTACHMENT_FAILED',
  ...over,
});
const fallbackNote = () =>
  tr('documents.storedAsAttachment', [
    unknownDoc.label,
    tr(DOCUMENT_KIND_KEYS.order_document.label),
  ]);

const result = (p: PendingImport, instances = [inst('inst-a', 'Maison')]) =>
  mount(ResultView, { props: { pendings: [p], instances, running: false } });
const retryButton = (w: ReturnType<typeof mount>) => w.get('.actions button.primary');

beforeEach(() => {
  vi.mocked(send).mockReset();
});

describe('RecoveryView: incomplete states', () => {
  it('unknown document kind shown as an order document, unknown fallback id ignored', () => {
    const w = mount(RecoveryView, {
      props: { pending: pending(), instance: inst('inst-a', 'Maison') },
    });
    expect(w.text()).toContain(fallbackNote());
    expect(w.text()).not.toContain('removed-doc');
    // No photo step: the only thing left is the document.
    expect(retryButton(w).text()).toBe(tr('recovery.retryInvoice'));
  });

  it('a file selected again is sent with the resume', async () => {
    vi.mocked(send).mockResolvedValue(ok(pending({ status: 'success' })) as never);
    const w = mount(RecoveryView, {
      props: { pending: pending(), instance: inst('inst-a', 'Maison') },
    });
    expect(retryButton(w).attributes('disabled')).toBeDefined();
    const file = { docId: 'manual-1', filename: 'recu-fictif.pdf', base64: 'JVBERi0=' };
    w.findComponent(DocumentPicker).vm.$emit('add', {
      doc: unknownDoc,
      file,
      replaceDetected: false,
    });
    await flushPromises();
    await retryButton(w).trigger('click');
    await flushPromises();
    expect(send).toHaveBeenCalledWith({
      type: 'import/retry',
      pendingId: 'p1',
      manualFiles: [file],
    });
    expect(w.emitted('updated')).toHaveLength(1);
  });

  it('a location list without locations is reported as unavailable', async () => {
    vi.mocked(send).mockResolvedValue(ok({ locations: null }) as never);
    const w = mount(RecoveryView, {
      props: {
        pending: pending({ entityId: null, error: 'LOCATION_NOT_FOUND' }),
        instance: inst('inst-a', 'Maison'),
      },
    });
    await flushPromises();
    expect(w.text()).toContain(tr('error.LOCATIONS_UNAVAILABLE'));
  });
});

describe('ResultView: incomplete states', () => {
  it('a running import without photo step lists no photo line', () => {
    const w = result(pending({ status: 'running', error: null }));
    const lines = w.findAll('ul.steps li').map((li) => li.text());
    expect(lines).toEqual([
      tr('result.stepCreate', [tr('result.stepDone')]),
      tr('result.stepUpdate', [tr('result.stepDone')]),
      tr('result.stepDocument', [
        unknownDoc.label,
        tr(DOCUMENT_KIND_KEYS.order_document.label),
        tr('result.stepPending'),
      ]),
    ]);
  });

  it('a success keeps the fallback note of the known document only', () => {
    const w = result(pending({ status: 'success', error: null }));
    expect(w.findAll('.photo-result').map((n) => n.text())).toContain(fallbackNote());
    expect(w.text()).not.toContain('removed-doc');
    expect(w.text()).toContain(tr('result.photoNotRequested'));
  });

  it('an import of a deleted instance names no instance and links nowhere', () => {
    const w = result(pending({ instanceId: 'inst-gone', status: 'success', error: null }), [
      inst('inst-a', 'Maison'),
      inst('inst-b', 'Atelier'),
    ]);
    expect(w.findAll('.imported-to')).toEqual([]);
    expect(w.find('a').exists()).toBe(false);
  });
});
