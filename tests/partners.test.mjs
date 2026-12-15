import test from 'node:test';
import assert from 'node:assert/strict';
import { partnersFromEntries } from '../src/lib/partners.ts';
import { publicLink } from '../src/lib/public-link.ts';

test('partner records honor default field names, ordering, activity and dimensions without record caps', () => {
  const entries = Array.from({ length: 30 }, (_, i) => ({
    data: {
      title: `Partner ${i}`,
      sort_order: 30 - i,
      logo: { id: `id-${i}`, width: 240, height: 120, meta: { storageKey: `file-${i}.png` } },
    },
  }));
  entries[0].data.active = false;
  entries[1].data.active = 0;

  const items = partnersFromEntries(entries, k => `https://media.example.invalid/${k}`);
  assert.equal(items.length, 28);
  assert.equal(items[0].name, 'Partner 29');
  assert.equal(items[0].image, 'https://media.example.invalid/file-29.png');
  assert.equal(items[0].alt, 'Partner 29');
  assert.equal(items[0].width, 240);
  assert.equal(items[0].height, 120);
  assert.equal(items[0].ground, 'light');
});

test('partner records support custom field mappings and disabling active/sortOrder filters', () => {
  const entries = [
    {
      data: {
        name: 'First Sponsor',
        website: 'https://first.example.invalid',
        mark: { id: 'm1', width: 300, height: 100, alt: 'First mark', meta: { storageKey: 'm1.svg' } },
        rank: 20,
        enabled: false,
        surface: 'dark',
      },
    },
    {
      data: {
        name: 'Second Sponsor',
        website: 'javascript:alert(1)',
        mark: { id: 'm2', meta: { storageKey: 'm2.png' } },
        altLabel: 'Custom alt',
        rank: 10,
        enabled: true,
      },
    },
  ];

  const mapped = partnersFromEntries(entries, k => `https://cdn.example.invalid/${k}`, {
    fields: { title: 'name', url: 'website', logo: 'mark', alt: 'altLabel', active: 'enabled', sortOrder: 'rank', ground: 'surface' },
  });
  assert.equal(mapped.length, 1);
  assert.equal(mapped[0].name, 'Second Sponsor');
  assert.equal(mapped[0].href, undefined);
  assert.equal(mapped[0].alt, 'Custom alt');
  assert.equal(mapped[0].ground, 'light');

  const unfilteredOrdered = partnersFromEntries(entries, k => `https://cdn.example.invalid/${k}`, {
    fields: { title: 'name', url: 'website', logo: 'mark', alt: 'altLabel', ground: 'surface', active: false, sortOrder: false },
  });
  assert.equal(unfilteredOrdered.length, 2);
  assert.equal(unfilteredOrdered[0].name, 'First Sponsor');
  assert.equal(unfilteredOrdered[0].alt, 'First mark');
  assert.equal(unfilteredOrdered[0].ground, 'dark');
  assert.equal(unfilteredOrdered[0].width, 300);
  assert.equal(unfilteredOrdered[0].height, 100);
  assert.equal(unfilteredOrdered[1].name, 'Second Sponsor');
});

test('public links reject executable protocols, protocol-relative hosts and obfuscated URLs', () => {
  for (const value of ['javascript:alert(1)', '//outside.invalid', '/\\outside.invalid', 'https:\n//outside.invalid']) {
    assert.equal(publicLink(value), undefined);
  }
  for (const value of ['/article/', '#email', 'https://example.invalid/', 'mailto:test@example.invalid']) {
    assert.equal(publicLink(value), value);
  }
});
