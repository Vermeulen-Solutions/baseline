import { publicLink } from './public-link.ts';
import { isCmsFlagEnabled } from './cms-flag.ts';
import { photo, photoUrl } from './photo-gallery.ts';
import type { Partner } from './partner';
export type { Partner } from './partner';

export interface PartnerFieldMap {
  title?: string;
  url?: string;
  logo?: string;
  alt?: string;
  active?: string | false;
  sortOrder?: string | false;
  ground?: string | false;
}

export interface PartnersFromEntriesOptions {
  fields?: PartnerFieldMap;
}

const DEFAULT_FIELDS = {
  title: 'title',
  url: 'url',
  logo: 'logo',
  alt: 'alt_text',
  active: 'active',
  sortOrder: 'sort_order',
  ground: 'logo_ground',
} as const;

/** Normalize published collection entries into PartnersPanel items. Caller owns query, limits and cache hints. */
export function partnersFromEntries(
  entries: { data: Record<string, any> }[],
  resolve?: (key: string) => string,
  options: PartnersFromEntriesOptions = {},
): Partner[] {
  const fields = { ...DEFAULT_FIELDS, ...options.fields };
  const activeField = fields.active;
  const sortField = fields.sortOrder;
  const groundField = fields.ground;
  const filtered = activeField === false
    ? entries.slice()
    : entries.filter(e => isCmsFlagEnabled(e.data[activeField]));
  const ordered = sortField === false
    ? filtered
    : filtered.sort((a, b) => Number(a.data[sortField] || 0) - Number(b.data[sortField] || 0));

  return ordered.flatMap(({ data }) => {
    const p = photo(data[fields.logo]);
    const image = p ? photoUrl(p, resolve) : '';
    if (!image) return [];
    const ground = groundField !== false && data[groundField] === 'dark' ? 'dark' as const : 'light' as const;
    return [{
      name: String(data[fields.title] || ''),
      href: publicLink(data[fields.url]),
      image,
      alt: String(data[fields.alt] || p?.alt || data[fields.title] || ''),
      ...(p?.width ? { width: p.width } : {}),
      ...(p?.height ? { height: p.height } : {}),
      ground,
    }];
  });
}
