// Layouts for the middle and end of a page. An opening belongs to --start.
// No generated public text. Each row says how a piece of evidence is viewed.

export const patterns = {
  offset:['wide','Title over wider view. Align an edge.','.TTTT./.WWWWW','.TTT/WWWW'],
  sweep:['wide','Full bleed. Inset note below.','WWWWWW/.CCC..','WWWWWW/.CCCC.'],
  plate:['wide','Full width result.','WWWWWW','W'],
  strand:['wide','Extend name past the edge.','WWWWW./...TTT','WWW./TTTT'],
  inlay:['edge','Tall detail beside title and result.','TT..DD/WWWWDD','TTT/WWW/.DD'],
  margin:['edge','Note in the margin.','..TTTT/CCWWWW','T/W/C'],
  diagonal:['edge','Small detail high, broad view below.','DD.CCC/.WWWWW','DD../CCCC/WWWW'],
  match:['edge','Join unequal views.','WWDDD./CCDDD.','WWDD/CCCC'],
  facing:['pair','Align title with the pair.','TTTT../WWWDDD','TT/WD'],
  hinge:['pair','One note under both views.','WWWDDD/..CC..','W/D/C'],
  proof:['pair','Follow the pair with a precise finding.','TTTTTT/WWWDDD/CCCC..','T/W/D/C'],
  interval:['pair','Center a pair at one scale.','.WWDD.','WW./.DD'],
  lens:['detail','Detail and note beside the whole.','WWWDDD/WWWCCC','WWWW/DDDD/CCCC'],
  specimen:['detail','Inset detail, note below.','..WWW./..CCC.','WWW./CCC.'],
  footnote:['detail','Small detail above a full spread.','...DD./WWWWWW/..CCC.','..DD/WWWW/CCCC'],
  centerfold:['detail','Center the work. Match the note below.','.WWWW./.CCCC.','W/C'],
  marginNote:['aside','Indent the note under the work.','WWWW../..CCCC','W/C'],
  aside:['aside','Small sample beside text.','WW.CCC','CCC/.WW'],
  contrast:['aside','Balance result and text.','WWWCCC','WWWW/.CCC'],
  voice:['aside','Offset the note below the work.','..WWWW/.CC...','C/W'],
  surface:['work','Center result above control.','.WWWW./.AAAA.','W/A'],
  inspector:['work','Keep the control just before its result.','WWWWTT/WWWWAA','T/A/W'],
  bench:['work','Wide demo between title and controls.','TTTT../WWWWWW/AAAAAA','T/W/A'],
  console:['work','Full result. Heading and controls below.','WWWWWW/TTTAAA','W/T/A'],
  gutter:['spread','Face one view with one passage.','TT.WWW/CC.WWW','T/W/C'],
  facingPage:['spread','Low detail beside the work.','WWW.../WWW.DD/WWW.CC','WWW/.DD/.CC'],
  step:['spread','Step from detail to wide view.','DD.WWW/...WWW/...CCC','DD./WWW/CCC'],
  rise:['spread','Stagger views. Drop the detail lower.','WWWW../WWWWDD/..CCDD','WWW./CCC./..DD'],
  contents:['rows','Group by day or kind. Separate with space.','TTTTTT/LLLLLL','T/L'],
  ledger:['rows','Inset together. Align prices or times.','.TTTT./.LLLL.','TTTTT./LLLLLL'],
  reading:['rows','Bring related facts close together.','.LLLL.','L'],
  entries:['rows','Align the heading with the first entry.','TTTTT./LLLLL.','T/L'],
  shelf:['shelf','Let a small choice change the whole view.','.LLLL./WWWWWW','L/W'],
  index:['shelf','Fit live choices beside one large view.','WWWWLL','W/L'],
  strip:['shelf','Spread the options. Explain one difference.','LLLLLL/CCCC..','L/C'],
  stack:['shelf','Preview above related choices.','WWWCCC/LLLLLL','WW./CCC/LLL'],
  close:['finish','Center terms beside the action.','.CCAA.','C/A'],
  receipt:['finish','Stack title, total and action.','.TTTT./.LLLL./.AAAA.','T/L/A'],
  return:['finish','Keep choice beside next step.','WWWCCC/WWWAAA','W/C/A'],
  signature:['finish','Action below one short passage.','.TTTT./.CCCC./.AAAA.','T/C/A'],
  apertureStage:['stage','Full-bleed 100svh aperture stage with docked corner HUD.','WWWWWW/TTCC.A','WWWW/TTCC/AAAA'],
  sandwichStage:['stage','Z-axis depth sandwich: monumental type behind foreground cutout.','.TTTT./.WWWW./CC..AA','TTTT/WWWW/CCAA'],
  instrumentStage:['stage','Synchronized full stage with live schematic datum and control.','WWWWDD/WWWWCA','WWWW/DDDD/CCAA'],
  bleedCounter:['diptych','Dominant bleed plate balanced by an offset detail across open ground.','WWWW../WWWWDD/..CCDD','WWWW/.CCC/..DD'],
  splitTension:['diptych','Asymmetric plates separated by negative space with quiet caption.','TT..DD/WWWWDD/..CC..','TTT./WWWW/.DDD/.CCC'],
  cantileverPair:['diptych','High detail cantilevered over a wide counter-drifting plate.','DD.TTT/..WWWW/..CCCC','DD../TTTT/WWWW/CCCC'],
  floatingIndex:['index','Borderless hairline index with cursor-coupled floating preview plate.','TT..../LLLLWW/LLLLWW','TTTT/LLLL/WWWW'],
  monumentIndex:['index','Monumental section lead beside live preview rows without cell borders.','TTLLLL/WWLLLL/CCLLLL','TT../WWWW/LLLL/CCCC'],
  stageRoster:['index','Active stage plate paired with a ruled selection index.','WWWWTT/WWWWLL/WWWWCA','WWWW/TTTT/LLLL/CCAA'],
  monumentCurtain:['curtain','Full-bleed closing curtain with monumental fitted wordmark and single threshold.','WWWWWW/TTTTTT/.CCAA.','WWWW/TTTT/CC../AAAA'],
  thresholdCurtain:['curtain','Atmospheric closing ground with monumental invitation and quiet hairline.','TTTTTT/WWWWWW/CC..AA','TTTT/WWWW/CCCC/AAAA'],
  portalCurtain:['curtain','Refracted closing plate framing a single commission action.','.TTTT./WWWWWW/..AA..','TTTT/WWWW/.AA.']
};

// Draw whole pages. Compare the image span and neighbors at both sizes.
const layouts=Object.create(null);
for(const [id,[part,,wide,phone]] of Object.entries(patterns)) {
  const scale=Math.max(...Array.from(wide.matchAll(/W+|D+/g),m=>m[0].length),0);
  const side=wide.split('/').some(r=>/[WD]/.test(r)&&/[TCAL]/.test(r));
  const order=[...new Set(phone.replace(/[./]/g,''))].join('');
  const rhythm=order.replace(/[WD]+/g,'W').replace(/[TC]/g,'T');
  (layouts[part]??=[]).push({id,scale,side,lead:rhythm[0],order,rhythm,full:wide.includes('LLLLLL')});
}

export function composition(parts,source,seed=0) {
  const basis=source+' '+seed;
  let x=0x811c9dc5;
  for (const c of basis) x=Math.imul(x^c.charCodeAt(0),0x01000193);
  const next=()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296};
  let best,score=Infinity;
  for(let i=0;i<32&&score;i++){
    let cost=0,last,second,third,full=false;
    const seen=new Set();
    const run=parts.map(p=>{
      const options=layouts[p.part];
      if(!options)return {...p};
      const pick=options[Math.floor(next()*options.length)];
      // Check the seam between sections even if their first rows differ.
      if(seen.has(pick.id))cost+=3;
      seen.add(pick.id);
      if(full&&pick.full)cost+=24;
      full||=pick.full;
      if(last?.rhythm===pick.rhythm)cost+=6;
      if(last?.id===pick.id)cost+=6;
      if(last?.order===pick.order)cost+=24;
      if(/[TLC]/.test(pick.order[0])&&last?.order.endsWith(pick.order[0]))cost+=pick.order[0]==='T'?24:4;
      if(last?.order.includes('L')&&['finish','curtain'].includes(p.part)&&pick.order.includes('L'))cost+=6;
      if(second){
        if(pick.side&&last.side&&second.side)cost+=24;
        if(pick.scale===last.scale&&pick.scale===second.scale)cost+=9;
        if(pick.lead===last.lead&&pick.lead===second.lead)cost+=(third?.lead===pick.lead?12:1);
      }
      third=second;second=last;last=pick;
      return {...p,pattern:pick.id,mirror:next()>.5&&!['rows','aside','finish','curtain'].includes(p.part)};
    });
    if(cost<score){score=cost;best=run;}
  }
  return best;
}

// Serialized into the editor too. Notes are only written to plain text.
// HTML and CSS are built entirely from the library's named patterns.
