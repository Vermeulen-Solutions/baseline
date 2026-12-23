// Pure fluid clamp(), spacing context resolution, and type/spacing scale generators.
import { MAX_TEXT_RATIO, SPACE_STEP_MULTIPLIERS, SPACE_PAIRS, isDisplayTextToken } from './design-system-lanes.mjs';

// Deliberately bounded affine grammar, not a general CSS evaluator. No eval or var resolution.
const UNSIGNED_CSS_NUMBER = '(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:e[+-]?\\d+)?';
const CSS_NUMBER = `[+-]?${UNSIGNED_CSS_NUMBER}`;
const FLUID_CLAMP = new RegExp(`^clamp\\(\\s*(${CSS_NUMBER})rem\\s*,\\s*([^,]+)\\s*,\\s*(${CSS_NUMBER})rem\\s*\\)$`, 'i');
const FLUID_AFFINE = new RegExp(`^(${CSS_NUMBER})rem\\s+([+-])\\s+(${UNSIGNED_CSS_NUMBER})(vi|vw)$`, 'i');
const FLUID_VIEWPORT = new RegExp(`^(${CSS_NUMBER})(vi|vw)$`, 'i');
const FLUID_AFFINE_CQI = new RegExp(`^(${CSS_NUMBER})rem\\s+([+-])\\s+(${UNSIGNED_CSS_NUMBER})(vi|vw|cqi)$`, 'i');
const FLUID_VIEWPORT_CQI = new RegExp(`^(${CSS_NUMBER})(vi|vw|cqi)$`, 'i');

export function parseFluidClamp(value, { allowCqi = false } = {}) {
  const match = String(value ?? '').trim().match(FLUID_CLAMP);
  if (!match) throw new Error('expected clamp(<min>rem, <affine viewport term>, <max>rem)');
  const minRem = Number(match[1]);
  const maxRem = Number(match[3]);
  let preferred = match[2].trim();
  if (/^calc\(/i.test(preferred) && preferred.endsWith(')')) preferred = preferred.slice(5, -1).trim();
  const affine = preferred.match(allowCqi ? FLUID_AFFINE_CQI : FLUID_AFFINE);
  const viewport = preferred.match(allowCqi ? FLUID_VIEWPORT_CQI : FLUID_VIEWPORT);
  if (!affine && !viewport) throw new Error(allowCqi ? 'expected rem + vi/vw/cqi' : 'expected rem + vi (legacy vw supported); cqi requires a separate documented container contract');
  const interceptRem = affine ? Number(affine[1]) : 0;
  const viewportCoefficient = affine ? Number(affine[3]) * (affine[2] === '-' ? -1 : 1) : Number(viewport[1]);
  const unit = (affine ? affine[4] : viewport[2]).toLowerCase();
  if (![minRem, maxRem, interceptRem, viewportCoefficient].every(Number.isFinite)) throw new Error('all clamp coefficients must be finite');
  if (!(minRem > 0 && maxRem >= minRem)) throw new Error('clamp bounds must satisfy 0 < min <= max');
  if (viewportCoefficient < 0 || (maxRem > minRem && viewportCoefficient === 0)) throw new Error('ascending scales require a positive viewport coefficient (zero allowed for equal bounds)');
  const transitionRem = maxRem === minRem ? null : {
    min: (minRem - interceptRem) / viewportCoefficient * 100,
    max: (maxRem - interceptRem) / viewportCoefficient * 100,
  };
  if (transitionRem && (!Object.values(transitionRem).every(Number.isFinite) || transitionRem.max <= transitionRem.min)) throw new Error('interpolation domain must be finite and nonzero');
  return { minRem, maxRem, interceptRem, viewportCoefficient, unit, transitionRem };
}

/** Axis size is the viewport inline size for vi, physical width for legacy vw, or container inline size for display cqi. */
export function evaluateFluidClamp(value, { viewportSizePx, rootFontPx = 16, allowCqi = false } = {}) {
  if (!Number.isFinite(viewportSizePx) || viewportSizePx < 0 || !Number.isFinite(rootFontPx) || rootFontPx <= 0) throw new Error('Expected finite viewport size >= 0 and root font size > 0');
  const { minRem, maxRem, interceptRem, viewportCoefficient } = parseFluidClamp(value, { allowCqi });
  const preferred = interceptRem * rootFontPx + viewportCoefficient * (viewportSizePx / 100);
  const result = Math.max(minRem * rootFontPx, Math.min(preferred, maxRem * rootFontPx));
  if (!Number.isFinite(preferred) || !Number.isFinite(maxRem * rootFontPx) || !Number.isFinite(result)) throw new Error('Fluid evaluation overflow');
  return result;
}

export function validateClampToken(name, value) {
  try {
    parseFluidClamp(value, { allowCqi: isDisplayTextToken(name) });
    return null;
  } catch (error) {
    return `Token ${name}: ${error.message}; got: ${value}`;
  }
}

export function diagnoseFluidToken(name, value) {
  const allowCqi = isDisplayTextToken(name);
  const parsed = parseFluidClamp(value, { allowCqi });
  const baselinePx = evaluateFluidClamp(value, { viewportSizePx: 1280, allowCqi });
  const zoom = [2, 4].map(factor => ({
    factor,
    cssViewportPx: 1280 / factor,
    effectiveSizeRatio: evaluateFluidClamp(value, { viewportSizePx: 1280 / factor, allowCqi }) / baselinePx * factor,
  }));
  return {
    name, ...parsed,
    samples: [10, 20, 50, 80, 100].map(viewportRem => ({ viewportRem, sizeRem: evaluateFluidClamp(value, { viewportSizePx: viewportRem * 16, allowCqi }) / 16 })),
    rootFontSamples: [16, 20, 32].map(rootFontPx => ({ rootFontPx, sizePx: evaluateFluidClamp(value, { viewportSizePx: 1280, rootFontPx, allowCqi }) })),
    zoom,
    advisories: [
      ...(parsed.unit === 'vw' ? ['Legacy vw uses physical width; prefer vi for global tokens.'] : []),
      ...(parsed.unit === 'cqi' ? ['Container-relative cqi depends on an ancestor container-type: inline-size; reference samples evaluate container inline size at the same pixel steps.'] : []),
      ...(name.startsWith('--text-') && !allowCqi && zoom.some(sample => sample.effectiveSizeRatio < sample.factor - 0.001)
        ? ['Viewport shrink offsets text enlargement in the reference model; inspect rendered zoom and text-only resizing. This is not a WCAG verdict.'] : []),
    ],
  };
}

export const SPACING_CONTEXTS = {
  '--layout-section-padding': 'Section outer block padding',
  '--layout-container-gap': 'Section stack children',
  '--layout-content-gap': 'Container stack children',
  '--layout-grid-gap': 'Grid and managed grid tracks',
};

// Bounded reference model: no eval, browser execution or arbitrary CSS grammar.
export function resolveSpacing(name, values, environment = {}, trail = [], budget = { steps:0 }) {
  if (++budget.steps > 512) throw new Error('Spacing dependency expansion budget exceeded: ' + [...trail,name].join(' -> '));
  if (trail.length >= 32 || trail.includes(name)) throw new Error('Spacing dependency cycle/depth: ' + [...trail,name].join(' -> '));
  if (!(name in values)) throw new Error('Missing spacing reference: ' + [...trail,name].join(' -> '));
  const path = [...trail,name];
  const dependencies = new Set(path);
  const expanded = expand(values[name]);
  const px = length(expanded);
  if (!Number.isFinite(px) || px < 0) throw new Error('Expected nonnegative finite spacing: ' + path.join(' -> ') + ' received ' + expanded);
  return { value:values[name], expanded, px, dependencies:[...dependencies] };

  function expand(input) {
    let text = String(input).trim();
    if (text.length > 8192) throw new Error('Spacing expression too long: ' + path.join(' -> '));
    for (let count=0; text.includes('var('); count++) {
      if (count > 64) throw new Error('Spacing expansion limit: ' + path.join(' -> '));
      const start=text.indexOf('var('); let depth=1, end=start+4;
      for (; end<text.length && depth; end++) { if(text[end]==='(')depth++; if(text[end]===')')depth--; }
      if(depth)throw new Error('Unverified spacing syntax: ' + input);
      const args=text.slice(start+4,end-1), comma=args.indexOf(',');
      const ref=(comma<0?args:args.slice(0,comma)).trim();
      let replacement;
      if (ref in values) {
        const resolved=resolveSpacing(ref,values,environment,path,budget);
        resolved.dependencies.forEach(key=>dependencies.add(key)); replacement=resolved.expanded;
      }
      else if(comma>=0)replacement=expand(args.slice(comma+1));
      else throw new Error('Missing spacing reference: ' + [...path,ref].join(' -> '));
      text=text.slice(0,start)+replacement+text.slice(end);
    }
    return text;
  }
  function length(text, depth=0) {
    if(depth>32)throw new Error('Spacing arithmetic depth exceeded');
    text=text.trim();
    if(/^0(?:\.0+)?$/.test(text))return 0;
    const unit=text.match(/^([+-]?(?:\d+(?:\.\d+)?|\.\d+))(px|rem|vi|vw)$/);
    if(unit)return Number(unit[1]) * ({px:1,rem:environment.rootFontPx || 16,vi:(environment.viewportSizePx || 1280)/100,vw:(environment.viewportSizePx || 1280)/100})[unit[2]];
    if(text.startsWith('clamp('))return evaluateFluidClamp(text,{viewportSizePx:environment.viewportSizePx || 1280,rootFontPx:environment.rootFontPx || 16});
    if(text.startsWith('calc(') && text.endsWith(')')) {
      const inner=text.slice(5,-1);let level=0;
      for(let i=0;i<inner.length;i++) {
        if(inner[i]==='(')level++;if(inner[i]===')')level--;
        if(level===0 && inner[i]==='*') {
          const left=inner.slice(0,i).trim(), right=inner.slice(i+1).trim();
          if(/^[+-]?(?:\d*\.)?\d+$/.test(right))return length(left,depth+1)*Number(right);
          if(/^[+-]?(?:\d*\.)?\d+$/.test(left))return Number(left)*length(right,depth+1);
        }
        if(level===0 && /[+-]/.test(inner[i]) && /\s/.test(inner[i-1] || '') && /\s/.test(inner[i+1] || ''))return length(inner.slice(0,i),depth+1)+(inner[i]==='+'?1:-1)*length(inner.slice(i+1),depth+1);
      }
    }
    throw new Error('Unverified spacing syntax at ' + path.join(' -> ') + ': ' + text);
  }
}

export function spacingReport(tokens) {
  const values={...tokens.theme,...tokens.root};
  return Object.entries(SPACING_CONTEXTS).map(([name,consumer])=>{
    try {
      const samples=[320,390,1280,1440].flatMap(viewportSizePx=>[16,20,32].map(rootFontPx=>({viewportSizePx,rootFontPx,...resolveSpacing(name,values,{viewportSizePx,rootFontPx})})));
      return {name,consumer,status:'pass',samples};
    } catch(error) { return {name,consumer,status:error.message.startsWith('Unverified')?'unverified':'fail',error:error.message}; }
  });
}

export const TYPE_SCALE_RATIOS = {
  'minor-second': 1.067,
  'major-second': 1.125,
  'minor-third': 1.2,
  'major-third': 1.25,
  'perfect-fourth': 1.333,
  'augmented-fourth': 1.414,
  'perfect-fifth': 1.5,
};

export function round4(n) {
  return Number(Number(n).toFixed(4));
}

/**
 * Builds a fluid `clamp(minRem, calc(interceptRem + slopeVi), maxRem)` across minVwRem..maxVwRem.
 */
export function buildFluidClamp(minRem, maxRem, minVwRem = 20, maxVwRem = 80) {
  if (![minRem, maxRem, minVwRem, maxVwRem].every(Number.isFinite)) throw new Error('Fluid clamp inputs must be finite numbers');
  if (!(minVwRem >= 0 && maxVwRem > minVwRem && Number.isFinite(maxVwRem - minVwRem))) throw new Error('Fluid viewport domain must satisfy 0 <= min < max with finite width');
  const min = round4(minRem);
  const max = round4(maxRem);
  if (!(min > 0 && max >= min)) {
    throw new Error(`Fluid clamp bounds must satisfy 0 < min <= max (got ${min}..${max})`);
  }
  const slope = (max - min) / (maxVwRem - minVwRem);
  const intercept = round4(min - minVwRem * slope);
  const slopeVi = round4(slope * 100);
  if (![intercept, slopeVi].every(Number.isFinite) || (max > min && slopeVi <= 0)) throw new Error('Fluid coefficients cannot be represented at four decimal places');
  return `clamp(${min}rem, calc(${intercept}rem + ${slopeVi}vi), ${max}rem)`;
}

/**
 * Generates harmonious fluid `--text-step-*` tokens from a ratio name or number.
 */
export function generateTypeScale({ ratio = 1.25, baseMinRem = 1, baseMaxRem = 1.375 } = {}) {
  const r = typeof ratio === 'string' && TYPE_SCALE_RATIOS[ratio]
    ? TYPE_SCALE_RATIOS[ratio]
    : Number(ratio);
  if (!Number.isFinite(r) || r < 1.05 || r > 1.8) {
    throw new Error(`Invalid type scale ratio '${String(ratio)}'. Expected 1.05..1.8 or one of: ${Object.keys(TYPE_SCALE_RATIOS).join(', ')}`);
  }
  const minR = 1 + (r - 1) * 0.65;
  // A minimum below max / 2.5 would fail the resize-text rule; raise it to that floor.
  const text = (minRem, maxRem) => buildFluidClamp(Math.max(minRem, Math.ceil(round4(maxRem) / MAX_TEXT_RATIO * 1e4) / 1e4), maxRem);
  return {
    '--text-step--1': buildFluidClamp(Math.max(0.8125, baseMinRem / minR), Math.max(0.9375, baseMaxRem / r)),
    '--text-step-0': buildFluidClamp(baseMinRem, baseMaxRem),
    '--text-step-1': buildFluidClamp(baseMinRem * minR, baseMaxRem * r),
    '--text-step-2': buildFluidClamp(baseMinRem * (minR ** 2), baseMaxRem * (r ** 2)),
    '--text-step-3': text(baseMinRem * (minR ** 3), baseMaxRem * (r ** 3)),
    '--text-step-4': text(baseMinRem * (minR ** 4), baseMaxRem * (r ** 4)),
    '--text-step-5': text(baseMinRem * (minR ** 5), baseMaxRem * (r ** 5)),
    '--text-step-2-to-0': text(baseMinRem, baseMaxRem * (r ** 2)),
    '--text-step-3-to-1': text(baseMinRem * minR, baseMaxRem * (r ** 3)),
  };
}

/**
 * The primitive fluid space scale: Utopia's step multipliers (3xs..3xl) of a base step s
 * and the space pairs in SPACE_PAIRS. Every step grows from its minimum to minimum x
 * (baseMaxRem / baseMinRem) between 20 and 80rem.
 */
export function generateSpacePrimitives({ baseMinRem = 1, baseMaxRem = 1.5 } = {}) {
  const tokens = {};
  for (const [step, multiplier] of Object.entries(SPACE_STEP_MULTIPLIERS)) tokens[`--spacing-${step}`] = buildFluidClamp(baseMinRem * multiplier, baseMaxRem * multiplier);
  for (const [from, to] of SPACE_PAIRS) tokens[`--spacing-${from}-${to}`] = buildFluidClamp(baseMinRem * SPACE_STEP_MULTIPLIERS[from], baseMaxRem * SPACE_STEP_MULTIPLIERS[to]);
  return tokens;
}

/**
 * Generates harmonious fluid `--spacing-*` tokens from a spatial ratio.
 */
export function generateSpaceScale({ ratio = 1.5, baseMinRem = 1, baseMaxRem = 1.5 } = {}) {
  const r = Number(ratio);
  if (!Number.isFinite(r) || r < 1.15 || r > 2.2) {
    throw new Error(`Invalid space scale ratio '${String(ratio)}'. Expected a number between 1.15 and 2.2.`);
  }
  return {
    '--spacing-content': buildFluidClamp(baseMinRem, baseMaxRem),
    '--spacing-container': buildFluidClamp(baseMinRem, baseMaxRem * Math.max(1.15, r * 0.88)),
    '--spacing-grid': buildFluidClamp(baseMinRem * 1.25, baseMaxRem * r),
    '--spacing-xl-to-sm': buildFluidClamp(baseMinRem * 0.75, baseMaxRem * (r ** 1.75)),
    '--spacing-2xl-to-md': buildFluidClamp(baseMinRem * 1.25, baseMaxRem * (r ** 2.4)),
    '--spacing-section': buildFluidClamp(baseMinRem * 2.5, baseMaxRem * (r ** 3.1)),
    // Medium section step: two thirds of the full step at both ends.
    '--spacing-section-m': buildFluidClamp(baseMinRem * 2.5 * (2 / 3), baseMaxRem * (r ** 3.1) * (2 / 3)),
    ...generateSpacePrimitives({ baseMinRem, baseMaxRem }),
  };
}
