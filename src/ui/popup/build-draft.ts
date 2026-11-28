import {
  ALL_IDENTIFIER_KEYS,
  TEMPLATE_IDENTIFIER_KEYS,
  type IdentifierKey,
} from '@/shared/identifiers';
import type { OrderFieldSettings } from '@/shared/order-fields';
import { orderLinkUrl } from '@/shared/order-link';
import type { TagLine } from '@/shared/tags';
import type { NoDefaultReason } from '@/shared/warranty';
import type {
  DetectedProduct,
  DocumentRef,
  ImportDraft,
  LocationChoice,
  OrderFieldValue,
} from '@/shared/types';
import { templateChoiceFor, type LineTemplate } from './drafts';
import { identifiersDraft, type LineIdentifiers } from './identifiers';
import {
  mergedTemplateNames,
  orderFieldRows,
  orderFieldsFor,
  type LineOrderFields,
  type OrderFieldRow,
} from './order-fields';

/*
 * One product of the summary and the draft the import sends for it. Pure functions: everything the screen knows is
 * passed explicitly; no network, no storage, nothing logged.
 */

export interface Line {
  key: string;
  product: DetectedProduct | null;
  selected: boolean;
  draft: ImportDraft;
  /** `inherit` follows the order choice; `null` removes the location for this product (FR-014). */
  location: 'inherit' | LocationChoice | null;
  /** Why the warranty section is empty (spec 011): lives next to the draft, never sent nor persisted. */
  warrantyReason: NoDefaultReason | null;
  /** Tags of the product (spec 014): in memory only; only the checked ones are sent at confirmation. */
  tags: TagLine[];
  /** HomeBox template of the product (spec 018): in memory only; sent as `template` only when chosen. */
  template: LineTemplate;
  /**
   * Merchant and URL of the order fields (spec 019): created at opening even with the option off, never reset on a
   * change of target or template (FR-015, FR-018); gone with the popup.
   */
  orderFields: LineOrderFields;
  /** Spec 025: box « add a link to the order page » (checked by default); in memory only, kept across targets. */
  orderLink: boolean;
  /** Spec 027: manufacturer and model pre-filled from the product page, serial number typed; in memory only. */
  identifiers: LineIdentifiers;
}

/** Location of a line: its own choice, or the order choice when it inherits it. */
export const effectiveLocation = (
  line: Line,
  orderLocation: LocationChoice | null,
): LocationChoice | null => (line.location === 'inherit' ? orderLocation : line.location);

/** Address of the order page that can be attached for a line, or `null` (no box then). */
export const linkUrlOf = (line: Line): string | null => orderLinkUrl(line.draft.pageUrl);

/** Rows of the order fields of a line, with the settings of the target (only called with the option on). */
export const orderRowsOf = (line: Line, settings: OrderFieldSettings | null): OrderFieldRow[] =>
  settings ? orderFieldRows(settings, line.draft, line.orderFields, line.template) : [];

/** Template fields merged with an order field (FR-016), option on only; `undefined`: the behavior of spec 018. */
export const mergedNamesOf = (
  line: Line,
  settings: OrderFieldSettings | null,
): string[] | undefined =>
  settings?.enabled === true ? mergedTemplateNames(orderRowsOf(line, settings)) : undefined;

/** Spec 027 (D3): with a ready template, its section holds the manufacturer and model: the serial number only here. */
export function identifierKeysOf(line: Line): ReadonlySet<IdentifierKey> {
  return templateChoiceFor(line.template) === null ? ALL_IDENTIFIER_KEYS : TEMPLATE_IDENTIFIER_KEYS;
}

/** What the screen knows at confirmation, besides the line itself. */
export interface DraftContext {
  /** Documents selected for the import (shared by every line). */
  documents: DocumentRef[];
  /** Rows whose image could not be displayed: the photo is then not sent. */
  photoErrors: ReadonlySet<string>;
  /** Location chosen for the order (inherited by the lines with `location: 'inherit'`). */
  orderLocation: LocationChoice | null;
  /** Order-fields setting of the target (spec 019); `null`: the option is off. */
  orderSettings: OrderFieldSettings | null;
  /** Order-page link setting of the target (spec 025). */
  orderLinkOn: boolean;
  /** Spec 023: `entityTypeId` of a line, only for a type other than the server default; `{}` otherwise. */
  entityTypeFor: (key: string) => { entityTypeId?: string };
}

const copyOf = (loc: LocationChoice | null): LocationChoice | null =>
  loc ? { id: loc.id, path: [...loc.path] } : null;

function checkedTags(line: Line): { tags?: { name: string; id?: string; noCreate?: true }[] } {
  const tags = line.tags
    .filter((t) => t.checked)
    .map((t) => ({
      name: t.name,
      ...(t.id ? { id: t.id } : {}),
      // Spec 018 (FR-015): a default tag of a template is never created.
      ...(t.origin === 'template' ? { noCreate: true as const } : {}),
    }));
  return tags.length ? { tags } : {};
}

/** Spec 018: `template` only for a product with a template; no key at all otherwise (invariant 1). */
function templateOf(line: Line, settings: OrderFieldSettings | null) {
  // Spec 019: the fields merged with an order field are not sent (never two fields of the same name, invariant 3).
  const choice = templateChoiceFor(line.template, mergedNamesOf(line, settings));
  return choice ? { template: choice } : {};
}

/** Spec 019: `orderFields` only with the option on and a field to create; no key at all otherwise (FR-025). */
function orderFieldsOf(
  line: Line,
  settings: OrderFieldSettings | null,
): { orderFields?: OrderFieldValue[] } {
  if (settings?.enabled !== true) return {};
  const fields = orderFieldsFor(orderRowsOf(line, settings));
  return fields ? { orderFields: fields } : {};
}

/** Spec 025: `orderLink` only with the option on, the box checked and an address that can be attached; no key otherwise. */
function orderLinkOf(line: Line, orderLinkOn: boolean): { orderLink?: true } {
  return orderLinkOn && line.orderLink && linkUrlOf(line) !== null ? { orderLink: true } : {};
}

/** Draft of a line as the import sends it (specs 014, 018, 019: unchanged). */
export function buildDraft(l: Line, ctx: DraftContext): ImportDraft {
  return {
    ...l.draft,
    documents: ctx.documents,
    // Preview failed: the photo is "unavailable" (FR-009), not "not requested".
    photo: l.draft.photo && !ctx.photoErrors.has(l.key) ? { ...l.draft.photo } : null,
    location: copyOf(effectiveLocation(l, ctx.orderLocation)),
    // Deep copy: the reactive object of the screen is never shared with the message.
    // A lifetime warranty carries no date (the remembered one only serves to uncheck the box).
    warranty: l.draft.warranty
      ? {
          ...l.draft.warranty,
          expires: l.draft.warranty.lifetime ? null : l.draft.warranty.expires,
        }
      : null,
    // Only the checked tags, as plain copies; no key at all without a checked tag (sequence unchanged).
    ...checkedTags(l),
    // Spec 023: `entityTypeId` only for a type other than the server default; no key at all otherwise.
    ...ctx.entityTypeFor(l.key),
    ...templateOf(l, ctx.orderSettings),
    ...orderFieldsOf(l, ctx.orderSettings),
    ...orderLinkOf(l, ctx.orderLinkOn),
    // Spec 027: the filled identifiers only; no key at all without any (sequence unchanged).
    ...identifiersDraft(l.identifiers, identifierKeysOf(l)),
  };
}
