// Synthetic local fixtures. No CMS identities, private content or write endpoints.
import specimen from '../assets/styleguide-grid.svg';
import small from '../assets/styleguide-small.svg';
import portrait from '../assets/styleguide-portrait.svg';
export const fixtureVersion = 3;
export const smallImage = { src: small.src, width: 96, height: 64, alt: 'Authored 96 by 64 pixel circle specimen' };
export const portraitImage = { src: portrait.src, width: 200, height: 600, alt: 'Authored tall rectangular outline specimen' };
export const fixtureImage = { src: specimen.src, width: 1200, height: 800, alt: 'Synthetic image: circle centered on a rectangular grid' };
export const specimenTokens = ['page', 'surface', 'text', 'muted', 'border', 'action', 'on-action', 'focus'] as const;
export const componentCoverage = {
  rendered: ['Section', 'Container', 'Grid', 'Card', 'PartnersPanel', 'ResponsiveImage', 'Markdown', 'FormError', 'LogoTicker', 'Disclosure', 'Cluster', 'Sidebar', 'Tabs', 'CopyButton', 'Announcer', 'ThemeSelect', 'Heading', 'TableOfContents', 'Callout', 'Steps', 'MegaMenu', 'Modal', 'Carousel', 'PopoverMenu', 'FilterBar', 'Pagination', 'Breadcrumbs'],
  variants: {
    Disclosure: ['native independent/grouped', 'dark surface', 'long German summary', 'Markdown or platform-owned Portable Text body'],
    Cluster: ['wrapping actions', 'narrow RTL siblings'],
    Sidebar: ['main first', 'wide/narrow host', 'editor wrappers', 'single region'],
    Section: ['content', 'section'],
    Container: ['reading', 'content', 'wide', 'breakout (.content-grid)'],
    Grid: ['compact', 'standard', 'wide'],
    Card: ['stacked', 'horizontal (single-variable comparison with identical copy, media, metadata, and action)'],
    Button: ['.btn', '.btn--secondary', '.btn--ghost', 'disabled', 'default light, data-surface="dark", and data-ground="specimen-ground" grounds; hover/active/focus-visible via real input'],
    PartnersPanel: ['linked', 'unlinked', 'empty', 'dark artwork ground'],
    LogoTicker: ['animated with native stop control', 'single static item', 'RTL', 'empty renders nothing', 'reduced motion/print static'],
    Tabs: ['progressive no-JS sequential panels', 'ARIA tablist/tab/tabpanel', 'syncKey peer synchronization', 'keyboard navigation', 'print media layout'],
    CopyButton: ['explicit target ID', 'decoration exclusion', 'named Announcer integration', 'copied text and data-state feedback'],
    Announcer: ['explicit container ID', 'polite and assertive live-region channels', 'plain-text announcements'],
    ThemeSelect: ['light/dark/system choices', 'initialized standalone controller', 'select and toggle synchronization'],
    Heading: ['levels 3 and 4', 'explicit IDs', 'keyboard-focusable permalinks', 'scroll margins'],
    TableOfContents: ['nested levels 3 and 4', 'matching target IDs', 'pure-DOM scroll spy', 'aria-current single active link'],
    Callout: ['note', 'tip', 'caution', 'danger', 'zero-margin layout contract', 'non-alert aside accessibility'],
    Steps: ['semantic ol/li with native values', 'server-rendered number badges', 'logical connectors in LTR and RTL', 'zero-margin layout contract'],
    MegaMenu: ['WAI-ARIA Disclosure Navigation', 'native popover="auto" on desktop with <details name> zero-JS and mobile fallback', 'open panel slots', 'localized labels', 'safe-triangle hover bridge and touch isolation'],
    Modal: ['native <dialog> (showModal)', 'modal / drawer-start / drawer-end / sheet-bottom variants', 'backdrop-drag guard', 'reference-counted scroll lock', 'focus return and View Transitions teardown'],
    Carousel: ['CSS scroll-snap track with 0-KB JS fallback', 'single-press prev/next with aria-disabled boundaries', 'track and indicator keyboard navigation', 'RTL-safe cross-browser scrolling', 'optional counter/indicators announced via Announcer', 'reduced-motion instant scroll and View Transitions teardown'],
    PopoverMenu: ['WAI-ARIA Disclosure Popover on native popover="auto"', 'progressive CSS Anchor Positioning with viewport-clamped fallback', '390px edge collision clamping and RTL alignment', 'zero-JS <details> disclosure or direct-link fallbackHref', 'Escape/outside-click/focus-leave dismissal, focus return, and View Transitions teardown'],
    FilterBar: ['zero-JS <form method="get"> and real-link modes', 'progressive URL query sync with Back/Forward popstate and shareable links', 'aria-pressed buttons, aria-current links, and multi-facet inputs', 'type- and locale-aware sort select', 'live result counts via Announcer', 'explicit empty state and reset control with focus return', 'RTL-aware logical CSS and View Transitions teardown'],
    Pagination: ['0 KB client JS', 'semantic nav/ol with aria-current="page"', 'rel="prev"/rel="next" links and non-linked disabled boundary controls', 'windowed ellipses', 'localized labels and RTL-aware chevrons'],
    Breadcrumbs: ['0 KB client JS', 'semantic nav/ol with aria-current="page" plain-text current crumb', 'aria-hidden separators (slash/chevron/custom)', 'opt-in BreadcrumbList JSON-LD', 'localized labels and RTL-aware chevrons'],
  },
  stress: ['long heading/name', 'unbroken identifier', 'missing media', 'portrait 1:3', 'small native 96x64', 'invalid/disabled/empty controls', 'narrow placement', 'editorial breakout zone'],
  deferred: { publishing: 'Synthetic specimens verify presentation; test the selected publishing workflow separately.' },
  surfaceModes: 'Neutral light palette by default; 3-tier surfaces (--color-page, --color-surface, --color-elevated / .surface-elevated), data-surface="dark|light", and FOUC-free [data-surface-toggle] remap surface, text, muted, border, and focus tokens.',
  unsupported: ['No invented Card elevation variants or full dark theme', 'No native loading-button variant', 'External video/iframe/html embeds deliberately omitted: no third-party requests or executable fixture HTML', 'Editor save/reload is outside the common specimen scope'],
};
