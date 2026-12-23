// Shared Baseline theme/root/dark contract constants and aesthetic lane presets.

export const REQUIRED_THEME_TOKENS = [
  '--font-body',
  '--font-display',
  '--font-mono',
  '--font-accent',
  '--text-step--1',
  '--text-step-0',
  '--text-step-1',
  '--text-step-2',
  '--text-step-3-to-1',
  '--text-step-2-to-0',
  '--spacing-content',
  '--spacing-grid',
  '--spacing-container',
  '--spacing-section',
  '--spacing-2xl-to-md',
  '--spacing-xl-to-sm',
  '--color-page',
  '--color-surface',
  '--color-text',
  '--color-muted',
  '--color-border',
  '--color-action',
  '--color-on-action',
  '--color-focus',
  '--color-focus-on-dark',
  '--radius-control',
  '--radius-card',
  '--shadow-sm',
  '--shadow-md',
  '--shadow-lg',
  '--ease-smooth',
  '--ease-snappy',
  '--ease-spring',
];

/**
 * Starter @theme tokens that are part of the vocabulary but not of the required
 * contract: older sites without them stay valid, and the starter keeps them in
 * step with CONTRACT_STARTER_VALUES.optional.
 */
export const SPACE_STEP_MULTIPLIERS = { '3xs': 0.25, '2xs': 0.5, xs: 0.75, s: 1, m: 1.5, l: 2, xl: 3, '2xl': 4, '3xl': 6 };
// Adjacent pairs plus the pairs the semantic section tokens sit on.
export const SPACE_PAIRS = [
  ...Object.keys(SPACE_STEP_MULTIPLIERS).slice(0, -1).map((step, index) => [step, Object.keys(SPACE_STEP_MULTIPLIERS)[index + 1]]),
  ['s', 'l'], ['l', '2xl'], ['xl', '3xl'],
];

export const isDisplayTextToken = name => name === '--text-display' || name.startsWith('--text-display-');

export const OPT_IN_DISPLAY_TOKENS = [
  '--text-display',
  '--text-display-hero',
  '--text-display-section',
];

export const OPTIONAL_THEME_TOKENS = [
  '--text-body',
  ...OPT_IN_DISPLAY_TOKENS,
  '--text-step-3',
  '--text-step-4',
  '--text-step-5',
  '--spacing-section-m',
  ...Object.keys(SPACE_STEP_MULTIPLIERS).map(step => `--spacing-${step}`),
  ...SPACE_PAIRS.map(([from, to]) => `--spacing-${from}-${to}`),
  '--color-subtle',
  '--duration-fast',
  '--duration-base',
  '--duration-slow',
  '--duration-slower',
  '--duration-entrance',
  '--duration-dramatic',
  '--ease-settle',
  '--ease-exit',
  '--radius-pill',
  '--focus-ring-width',
  '--focus-ring-offset',
  '--z-behind',
  '--z-raised',
  '--z-layer-1',
  '--z-layer-2',
  '--z-layer-3',
  '--z-layer-10',
  '--z-sticky',
  '--z-skip',
  '--z-overlay',
  '--breakpoint-sm',
  '--breakpoint-md',
];

/**
 * WCAG 1.4.4 resize text: a fluid text token whose maximum is at most 2.5 times its
 * minimum lets 200% enlargement be reached at every viewport width with browser zoom
 * (Maxwell Barvian, Smashing Magazine, 2023). design:tokens fails a token above it.
 */
export const MAX_TEXT_RATIO = 2.5;

export const STRICT_THEME_NAMESPACES = ['--color-*', '--text-*', '--radius-*', '--shadow-*'];

export const REQUIRED_ROOT_TOKENS = [
  '--color-link',
  '--measure-reading',
  '--measure-content',
  '--measure-content-safe',
  '--measure-wide',
  '--header-height',
  '--scroll-offset',
  '--layout-section-padding',
  '--layout-container-gap',
  '--layout-content-gap',
  '--layout-grid-gap',
];

export const REQUIRED_DARK_SURFACE_TOKENS = [
  '--color-link',
  '--color-surface',
  '--color-text',
  '--color-muted',
  '--color-border',
  '--color-focus',
];

export const OPTIONAL_DARK_SURFACE_TOKENS = [
  '--color-subtle',
];

export const DARK_FIRST_LANE_SEEDS = {
  neutral: { canvas: 'oklch(14% 0.018 260)', accent: 'oklch(43% 0.14 250)' },
  'technical-systems': { canvas: 'oklch(13% 0.02 250)', accent: 'oklch(44% 0.17 255)' },
  'product-led-minimalism': { canvas: 'oklch(14% 0.016 265)', accent: 'oklch(42% 0.18 272)' },
  'editorial-paper': { canvas: 'oklch(14.5% 0.018 55)', accent: 'oklch(42% 0.15 28)' },
  'luminous-futurism': { canvas: 'oklch(12% 0.022 265)', accent: 'oklch(42% 0.19 262)' },
};

export const AESTHETIC_LANES = {
  neutral: {
    name: 'Neutral Baseline',
    description: 'Clean, unopinionated starter tokens ready for brand adaptation.',
    record: {
      lane: 'Custom / existing brand — neutral baseline foundation adapted to client brand requirements',
      metaphor: 'Architectural drafting paper and balanced structural grid lines',
      typography: 'Display: System Sans, Body: System Sans (clean neo-grotesque hierarchy)',
      canvas: 'Crisp daylight page ground (oklch(99% 0.004 250)) with pure white surface cards',
      action: 'High-contrast cobalt action (oklch(43% 0.14 250)) with pure white on-action label ink',
      borders: 'Subtle 1px structural borders (oklch(85% 0.015 260)) with 0.75rem card radius',
      density: 'Balanced section rhythm (clamp(3rem, calc(1rem + 10vi), 9rem)) and 68ch reading measure',
      antiPatterns: 'No unverified low-contrast gray text; no consecutive identical 3-column card grids; no unquarantined client-side animation bloat',
    },
    theme: {
      '--font-body': 'ui-sans-serif, system-ui, sans-serif',
      '--font-display': 'ui-sans-serif, system-ui, sans-serif',
      '--color-page': 'oklch(99% 0.004 250)',
      '--color-surface': 'oklch(100% 0 0)',
      '--color-text': 'oklch(24% 0.02 260)',
      '--color-muted': 'oklch(46% 0.02 260)',
      '--color-border': 'oklch(85% 0.015 260)',
      '--color-action': 'oklch(43% 0.14 250)',
      '--color-on-action': 'oklch(100% 0 0)',
      '--color-focus': 'oklch(52% 0.18 250)',
      '--color-focus-on-dark': 'oklch(76% 0.13 250)',
      '--spacing-section': 'clamp(3rem, calc(1rem + 10vi), 9rem)',
      '--radius-control': '0.375rem',
      '--radius-card': '0.75rem',
    },
    root: {
      '--measure-reading': '68ch',
      '--measure-content': '76rem',
      '--measure-wide': '88rem',
    },
    dark: {
      '--color-surface': 'var(--surface-dark-bg, oklch(18% 0.02 260))',
      '--color-text': 'var(--surface-dark-text, oklch(96% 0.005 250))',
      '--color-muted': 'var(--surface-dark-muted, oklch(72% 0.015 260))',
      '--color-border': 'var(--surface-dark-border, oklch(30% 0.02 260))',
      '--color-focus': 'var(--color-focus-on-dark)',
    },
  },
  'technical-systems': {
    name: 'Technical Systems',
    description: 'Precision slate canvas, crisp 1px borders, high-contrast cobalt action, and compact structural density.',
    typeScale: 'minor-third',
    record: {
      lane: 'Technical Systems — precision engineering grid and high-density operational clarity',
      metaphor: 'Calibrated laboratory instrumentation and anodized aluminum blueprints',
      typography: 'Display: System Sans, Body: System Sans (tight display tracking with tabular numeral discipline)',
      canvas: 'Cool technical slate ground (oklch(98.5% 0.004 250)) paired with deep carbon dark surfaces (oklch(16% 0.02 250))',
      action: 'Signal cobalt action (oklch(44% 0.17 255)) with crisp focus rings',
      borders: 'Exposed 1px structural hairlines (oklch(84% 0.012 250)) with sharp 0.375rem card corners',
      density: 'Compact, information-rich section pacing (clamp(2.5rem, calc(1rem + 7.5vi), 7rem)) and 66ch measure',
      antiPatterns: 'No soft pastel gradients or blurred blobs; no oversized pill buttons; no decorative illustrations without technical meaning',
    },
    theme: {
      '--font-body': 'ui-sans-serif, system-ui, sans-serif',
      '--font-display': 'ui-sans-serif, system-ui, sans-serif',
      '--color-page': 'oklch(98.5% 0.004 250)',
      '--color-surface': 'oklch(100% 0 0)',
      '--color-text': 'oklch(18% 0.02 250)',
      '--color-muted': 'oklch(43% 0.02 250)',
      '--color-border': 'oklch(84% 0.012 250)',
      '--color-action': 'oklch(44% 0.17 255)',
      '--color-on-action': 'oklch(99% 0.002 255)',
      '--color-focus': 'oklch(50% 0.19 255)',
      '--color-focus-on-dark': 'oklch(78% 0.15 255)',
      '--spacing-section': 'clamp(2.5rem, calc(1rem + 7.5vi), 7rem)',
      '--radius-control': '0.25rem',
      '--radius-card': '0.375rem',
    },
    root: {
      '--measure-reading': '66ch',
      '--measure-content': '78rem',
      '--measure-wide': '90rem',
    },
    dark: {
      '--color-surface': 'var(--surface-dark-bg, oklch(16% 0.02 250))',
      '--color-text': 'var(--surface-dark-text, oklch(97% 0.005 250))',
      '--color-muted': 'var(--surface-dark-muted, oklch(76% 0.015 250))',
      '--color-border': 'var(--surface-dark-border, oklch(30% 0.02 250))',
      '--color-focus': 'var(--color-focus-on-dark)',
    },
  },
  'product-led-minimalism': {
    name: 'Product-Led Minimalism',
    description: 'Airy warm-alabaster canvas, charcoal ink, confident brand action, concentric card radii, and generous section rhythm.',
    typeScale: 'major-third',
    record: {
      lane: 'Product-Led Minimalism — daylight-first clarity, generous whitespace, and tactile card geometry',
      metaphor: 'Architectural gallery daylight on matte alabaster surfaces',
      typography: 'Display: System Sans, Body: System Sans (confident display proportions over calm reading prose)',
      canvas: 'Warm alabaster page ground (oklch(99% 0.003 95)) with crisp elevated surface cards',
      action: 'Deep indigo-violet action (oklch(42% 0.18 272)) with high-contrast alabaster ink',
      borders: 'Refined warm borders (oklch(88% 0.008 95)) with concentric 0.875rem card and 0.5rem control radii',
      density: 'Airy, spacious section rhythm (clamp(3.25rem, calc(1.25rem + 10vi), 9.5rem)) and 65ch reading measure',
      antiPatterns: 'No cluttered multi-sidebar layouts; no heavy dark-mode neon glows; no consecutive identical 3-column feature grids',
    },
    theme: {
      '--font-body': 'ui-sans-serif, system-ui, sans-serif',
      '--font-display': 'ui-sans-serif, system-ui, sans-serif',
      '--color-page': 'oklch(99% 0.003 95)',
      '--color-surface': 'oklch(100% 0 0)',
      '--color-text': 'oklch(19% 0.012 265)',
      '--color-muted': 'oklch(44% 0.015 265)',
      '--color-border': 'oklch(88% 0.008 95)',
      '--color-action': 'oklch(42% 0.18 272)',
      '--color-on-action': 'oklch(99.5% 0.002 95)',
      '--color-focus': 'oklch(50% 0.19 272)',
      '--color-focus-on-dark': 'oklch(80% 0.14 272)',
      '--spacing-section': 'clamp(3.25rem, calc(1.25rem + 10vi), 9.5rem)',
      '--radius-control': '0.5rem',
      '--radius-card': '0.875rem',
    },
    root: {
      '--measure-reading': '65ch',
      '--measure-content': '76rem',
      '--measure-wide': '88rem',
    },
    dark: {
      '--color-surface': 'var(--surface-dark-bg, oklch(17% 0.018 265))',
      '--color-text': 'var(--surface-dark-text, oklch(97.5% 0.004 95))',
      '--color-muted': 'var(--surface-dark-muted, oklch(77% 0.012 265))',
      '--color-border': 'var(--surface-dark-border, oklch(31% 0.018 265))',
      '--color-focus': 'var(--color-focus-on-dark)',
    },
  },
  'editorial-paper': {
    name: 'Editorial Paper',
    description: 'Tactile warm paper canvas, deep espresso ink, editorial terracotta accent, crisp rules, and high typographic contrast.',
    typeScale: 'perfect-fourth',
    record: {
      lane: 'Editorial Paper — warm archival print craft with high serif/sans typographic contrast',
      metaphor: 'Archival cotton bond paper, deep espresso letterpress ink, and engraved column rules',
      typography: 'Display: Georgia, Body: System Sans (high-contrast editorial serif headlines paired with clean humanist sans body)',
      canvas: 'Warm archival paper ground (oklch(97.5% 0.012 82)) with cream card surfaces (oklch(99.2% 0.006 85))',
      action: 'Editorial terracotta action (oklch(42% 0.15 28)) with warm ivory label ink',
      borders: 'Crisp 1px editorial rules (oklch(86% 0.018 78)) and tailored 0.25rem card corners without drop shadows',
      density: 'Generous editorial pacing (clamp(3.25rem, calc(1.25rem + 10vi), 9.25rem)) and 64ch reading measure',
      antiPatterns: 'No floating SaaS card shadows; no neon or purple gradients; no uncaptioned decorative stock widgets',
    },
    theme: {
      '--font-body': 'ui-sans-serif, system-ui, sans-serif',
      '--font-display': 'Georgia, Cambria, "Times New Roman", Times, serif',
      '--color-page': 'oklch(97.5% 0.012 82)',
      '--color-surface': 'oklch(99.2% 0.006 85)',
      '--color-text': 'oklch(20% 0.02 55)',
      '--color-muted': 'oklch(43% 0.025 58)',
      '--color-border': 'oklch(86% 0.018 78)',
      '--color-action': 'oklch(42% 0.15 28)',
      '--color-on-action': 'oklch(99% 0.005 82)',
      '--color-focus': 'oklch(48% 0.16 28)',
      '--color-focus-on-dark': 'oklch(80% 0.12 55)',
      '--spacing-section': 'clamp(3.25rem, calc(1.25rem + 10vi), 9.25rem)',
      '--radius-control': '0.1875rem',
      '--radius-card': '0.25rem',
    },
    root: {
      '--measure-reading': '64ch',
      '--measure-content': '74rem',
      '--measure-wide': '86rem',
    },
    dark: {
      '--color-surface': 'var(--surface-dark-bg, oklch(18% 0.018 55))',
      '--color-text': 'var(--surface-dark-text, oklch(96.5% 0.01 82))',
      '--color-muted': 'var(--surface-dark-muted, oklch(77% 0.016 75))',
      '--color-border': 'var(--surface-dark-border, oklch(32% 0.02 55))',
      '--color-focus': 'var(--color-focus-on-dark)',
    },
  },
  'luminous-futurism': {
    name: 'Luminous Futurism',
    description: 'Atmospheric cool canvas paired with deep obsidian dark surfaces, electric indigo/cyan accents, and smooth motion.',
    typeScale: 'perfect-fifth',
    record: {
      lane: 'Luminous Futurism — atmospheric precision with deep obsidian dark surfaces and disciplined luminous accents',
      metaphor: 'Optical glass prisms and precision telemetry over deep obsidian slate',
      typography: 'Display: System Sans, Body: System Sans (geometric display headlines with high-clarity body copy)',
      canvas: 'Cool atmospheric daylight ground (oklch(98.2% 0.008 265)) paired with deep obsidian dark sections (oklch(14.5% 0.025 265))',
      action: 'Electric indigo action (oklch(42% 0.19 262)) and luminous cyan dark-surface focus rings (oklch(82% 0.14 215))',
      borders: 'Subtle luminous hairline borders (oklch(86% 0.016 265) light, oklch(29% 0.028 265) dark) with 0.75rem card radius',
      density: 'Dynamic section rhythm (clamp(3rem, calc(1rem + 9.5vi), 8.75rem)) alternating light and dark surface bands',
      antiPatterns: 'No muddy low-contrast text on dark backgrounds; no rainbow gradient text; no un-throttled background canvas animations',
    },
    theme: {
      '--font-body': 'ui-sans-serif, system-ui, sans-serif',
      '--font-display': 'ui-sans-serif, system-ui, sans-serif',
      '--color-page': 'oklch(98.2% 0.008 265)',
      '--color-surface': 'oklch(99.5% 0.004 265)',
      '--color-text': 'oklch(17% 0.025 265)',
      '--color-muted': 'oklch(43% 0.025 265)',
      '--color-border': 'oklch(86% 0.016 265)',
      '--color-action': 'oklch(42% 0.19 262)',
      '--color-on-action': 'oklch(99% 0.004 265)',
      '--color-focus': 'oklch(52% 0.2 230)',
      '--color-focus-on-dark': 'oklch(82% 0.14 215)',
      '--spacing-section': 'clamp(3rem, calc(1rem + 9.5vi), 8.75rem)',
      '--radius-control': '0.4375rem',
      '--radius-card': '0.75rem',
    },
    root: {
      '--measure-reading': '66ch',
      '--measure-content': '78rem',
      '--measure-wide': '90rem',
    },
    dark: {
      '--color-surface': 'var(--surface-dark-bg, oklch(14.5% 0.025 265))',
      '--color-text': 'var(--surface-dark-text, oklch(97% 0.008 250))',
      '--color-muted': 'var(--surface-dark-muted, oklch(76% 0.018 255))',
      '--color-border': 'var(--surface-dark-border, oklch(29% 0.028 265))',
      '--color-focus': 'var(--color-focus-on-dark)',
    },
  },
};

/**
 * Baseline starter values for every required contract token, mirroring the root
 * src/styles/global.css. Older sites use them only as reviewed suggestions when
 * adopting the contract (`--add-missing`); they are not client calibration.
 */
export const CONTRACT_STARTER_VALUES = {
  theme: {
    '--font-body': 'ui-sans-serif, system-ui, sans-serif',
    '--font-display': 'ui-sans-serif, system-ui, sans-serif',
    '--font-mono': 'ui-monospace, Menlo, Consolas, "Liberation Mono", monospace',
    '--font-accent': 'Georgia, Cambria, "Times New Roman", Times, serif',
    '--text-step--1': 'clamp(0.875rem, calc(0.8333rem + 0.2083vi), 1rem)',
    '--text-step-0': 'clamp(1rem, calc(0.8333rem + 0.8333vi), 1.5rem)',
    '--text-step-1': 'clamp(1.25rem, calc(1rem + 1.25vi), 2rem)',
    '--text-step-2': 'clamp(1.75rem, calc(1.25rem + 2.5vi), 3.25rem)',
    '--text-step-3-to-1': 'clamp(1.75rem, calc(0.9167rem + 4.1667vi), 4.25rem)',
    '--text-step-2-to-0': 'clamp(1.3125rem, calc(0.6667rem + 3.2292vi), 3.25rem)',
    '--spacing-content': 'clamp(1rem, calc(0.8333rem + 0.8333vi), 1.5rem)',
    '--spacing-grid': 'clamp(1.25rem, calc(0.9167rem + 1.6667vi), 2.25rem)',
    '--spacing-container': 'clamp(1rem, calc(0.6667rem + 1.6667vi), 2rem)',
    '--spacing-section': 'clamp(3rem, calc(1rem + 10vi), 9rem)',
    '--spacing-2xl-to-md': 'clamp(1.25rem, calc(-0.5rem + 8.75vi), 6.5rem)',
    '--spacing-xl-to-sm': 'clamp(0.75rem, calc(-0.3333rem + 5.4167vi), 4rem)',
    '--color-page': 'oklch(99% 0.004 250)',
    '--color-surface': 'oklch(100% 0 0)',
    '--color-text': 'oklch(24% 0.02 260)',
    '--color-muted': 'oklch(46% 0.02 260)',
    '--color-border': 'oklch(85% 0.015 260)',
    '--color-action': 'oklch(43% 0.14 250)',
    '--color-on-action': 'oklch(100% 0 0)',
    '--color-focus': 'oklch(52% 0.18 250)',
    '--color-focus-on-dark': 'oklch(76% 0.13 250)',
    '--radius-control': '0.375rem',
    '--radius-card': '0.75rem',
    '--shadow-sm': '0 2px 4px -1px oklch(from var(--color-text) l c h / 0.04), 0 4px 6px -1px oklch(from var(--color-text) l c h / 0.06), 0 8px 10px -2px oklch(from var(--color-text) l c h / 0.05)',
    '--shadow-md': '0 2px 4px -2px oklch(from var(--color-text) l c h / 0.05), 0 6px 10px -2px oklch(from var(--color-text) l c h / 0.07), 0 14px 20px -4px oklch(from var(--color-text) l c h / 0.07), 0 24px 32px -6px oklch(from var(--color-text) l c h / 0.05)',
    '--shadow-lg': '0 2px 4px -2px oklch(from var(--color-text) l c h / 0.04), 0 6px 12px -2px oklch(from var(--color-text) l c h / 0.06), 0 16px 24px -4px oklch(from var(--color-text) l c h / 0.07), 0 28px 36px -6px oklch(from var(--color-text) l c h / 0.07), 0 44px 52px -8px oklch(from var(--color-text) l c h / 0.06), 0 64px 72px -12px oklch(from var(--color-text) l c h / 0.05)',
    '--ease-smooth': 'cubic-bezier(0.22, 1, 0.36, 1)',
    '--ease-snappy': 'cubic-bezier(0.16, 1, 0.3, 1)',
    '--ease-spring': 'linear(0, 0.009, 0.035 2.1%, 0.141, 0.281 6.7%, 0.723 12.9%, 0.938 16.7%, 1.017, 1.077, 1.121, 1.149 24.3%, 1.159, 1.163, 1.161, 1.154 29.9%, 1.129 32.8%, 1.051 39.6%, 1.017 43.1%, 0.991, 0.977 51%, 0.974 53.8%, 0.975 57.1%, 0.997 69.8%, 1.003 76.9%, 1.004 83.8%, 1)',
  },
  root: {
    '--color-link': 'var(--color-action)',
    '--measure-reading': '68ch',
    '--measure-content': '76rem',
    '--measure-content-safe': 'min(var(--measure-content), calc(100% - var(--spacing-container) * 2))',
    '--measure-wide': '88rem',
    '--header-height': '0px',
    '--scroll-offset': '1.5rem',
    '--layout-section-padding': 'var(--spacing-section)',
    '--layout-container-gap': 'var(--spacing-grid)',
    '--layout-content-gap': 'var(--spacing-content)',
    '--layout-grid-gap': 'var(--spacing-grid)',
  },
  dark: {
    '--color-link': 'var(--surface-dark-link, var(--color-focus-on-dark))',
    '--color-surface': 'var(--surface-dark-bg, oklch(18% 0.02 260))',
    '--color-text': 'var(--surface-dark-text, oklch(96% 0.005 250))',
    '--color-muted': 'var(--surface-dark-muted, oklch(72% 0.015 260))',
    '--color-border': 'var(--surface-dark-border, oklch(30% 0.02 260))',
    '--color-focus': 'var(--color-focus-on-dark)',
  },
};


export const LANE_DEFAULTS_MARKER = '<!-- art-direction-record: lane defaults from design:tokens. Replace every line with this site\'s decisions, then delete this comment. -->';
