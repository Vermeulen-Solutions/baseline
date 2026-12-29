// Separate connected regions of light, shadow or one sampled colour.
// The `aperture` entry point runs inside the local editor and the blank measurement tab,
// so this module stays dependency-free and self-contained.

export function aperture(input) {
  function pixels(img) {
    const iw=img.naturalWidth,ih=img.naturalHeight,scale=Math.min(1,1280/Math.max(iw,ih));
    const canvas=document.createElement('canvas');
    const w=canvas.width=Math.max(1,Math.round(iw*scale));
    const h=canvas.height=Math.max(1,Math.round(ih*scale));
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(img,0,0,w,h);
    return ctx.getImageData(0,0,w,h);
  }

  // Maximise separation between the two groups. Place the boundary in the
  // gap for flat colours, rather than one shade away from the darker group.
  function between(hist,count) {
    let mass=0,sum=0,total=0,max=-1,split=128;
    for(let i=0;i<256;i++)total+=i*hist[i];
    for(let i=0;i<255;i++){
      mass+=hist[i];sum+=i*hist[i];
      if(!mass||mass===count)continue;
      const lo=sum/mass,hi=(total-sum)/(count-mass);
      const score=mass*(count-mass)*(hi-lo)**2;
      if(score>max){
        max=score;split=Math.max(1,Math.min(255,Math.round((hi+lo)/2)));
      }
    }
    return split;
  }

  function smooth(a,w,h) {
    const tmp=new Uint8Array(a.length);
    for(let i=0;i<a.length;i++){
      const left=i%w?i-1:i,right=(i+1)%w?i+1:i;
      tmp[i]=(a[left]+2*a[i]+a[right]+2)>>2;
    }
    for(let i=0;i<a.length;i++){
      const top=i>=w?i-w:i,bottom=i+w<a.length?i+w:i;
      a[i]=(tmp[top]+2*tmp[i]+tmp[bottom]+2)>>2;
    }
  }

  // Convex hull from row extrema. Keeps straight edges through detail in a pane.
  function envelope(queue,n,w,mask) {
    const lo=new Map(),hi=new Map();
    for(let j=0;j<n;j++){
      const x=queue[j]%w,y=(queue[j]/w)|0;
      if(!lo.has(y)||lo.get(y)>x)lo.set(y,x);
      if(!hi.has(y)||hi.get(y)<x)hi.set(y,x);
    }
    function chain(points,side) {
      const row=[];
      for(const [y,x] of [...points].sort((a,b)=>a[0]-b[0])){
        while(row.length>=2){
          const [a,b]=row[row.length-2],[c,d]=row[row.length-1];
          if(side*((c-a)*(x-d)-(d-b)*(y-c))>0)break;
          row.pop();
        }
        row.push([y,x]);
      }
      for(let j=1;j<row.length;j++){
        const [a,b]=row[j-1],[c,d]=row[j];
        for(let y=a+1;y<c;y++)points.set(y,Math.round(b+(d-b)*(y-a)/(c-a)));
      }
    }
    chain(lo,1);chain(hi,-1);
    for(const [y,x] of lo)mask.fill(255,y*w+x,y*w+hi.get(y)+1);
  }

  // Opt in for a front view of a bottle. Trust the opposite edge only
  // if the neck and body share one axis and only one side flares at the
  // bottom. The mask can only lose pixels, never gain invented ones.
  function trimBottle(mask,data,w,h,L,T,R,B){
    const rows=[];
    for(let y=T;y<B;y++){
      let left=w,right=0,n=0;
      for(let i=y*w+L,x=L;x<R;x++,i++){
        if(mask[i]<2||data[i*4+3]<32)continue;
        if(x<left)left=x;
        right=x+1;n++;
      }
      if(n)rows.push([y,left,right,n]);
    }
    const n=rows.length;
    if(n<100||n!==rows[n-1][0]-rows[0][0]+1||rows[0][0]<=T||rows[n-1][0]>=B-1)return;
    const median=a=>a.sort((a,b)=>a-b)[Math.floor(a.length/2)];
    const range=(from,to)=>rows.slice(Math.floor(from*n),Math.ceil(to*n));
    const body=range(.36,.86),size=median(body.map(([,l,r])=>r-l));
    const axis=median(body.map(([,l,r])=>(l+r)/2));
    if(size<54||n/size<1.38||n/size>6)return;
    const neck=median(range(.04,.11).map(([,l,r])=>r-l));
    if(neck>size*.81||neck<size*.11)return;
    if(rows.some(([,l,r])=>l<=L||r>=R))return;
    if(range(.01,.9).some(([,l,r,m])=>m<.97*(r-l)||r-l>size*1.12||Math.abs((l+r)/2-axis)>size*.033))return;
    const foot=range(.9,1);
    let excess=0,peak=0;
    for(const [,l,r] of foot){
      if(l>=axis||r<=axis)return;
      const d=(l+r)-2*axis;
      peak=Math.max(peak,axis-l,r-axis);
      if(Math.abs(d)<size*.06)continue;
      if(d*excess<0)return;
      excess+=d;
    }
    if(peak<size*.56||Math.abs(excess)<size*n*.0012)return;
    for(const [y,l,r] of foot){
      if(excess>0&&r+l>2*axis+1)mask.fill(0,w*y+2*axis-l,w*y+r);
      if(excess<0&&r+l<2*axis-1)mask.fill(0,w*y+l,w*y+2*axis-r);
    }
    return excess>0?'right':'left';
  }

  function cut({width:w,height:h,data},options={}) {
    const {box=[0,0,100,100],sample,fill='holes',min=.07,omit=[]}=options;
    const bottle=options.mode==='bottle'&&!sample,largest=bottle||!!options.largest;
    const px=x=>Math.min(w-1,Math.max(0,Math.floor(w*x/100)));
    const py=y=>Math.min(h-1,Math.max(0,Math.floor(h*y/100)));
    const L=px(box[0]),T=py(box[1]),R=Math.min(w,Math.ceil(w*box[2]/100)),B=Math.min(h,Math.ceil(h*box[3]/100));
    const size=w*h,boxSize=(R-L)*(B-T),tone=new Uint8Array(size);
    const hist=new Uint32Array(256);
    const at=sample?4*(py(sample[1])*w+px(sample[0])):0;
    // A flat studio background is often lighter than both the pack and its
    // shadow. Separate by chroma too, to retain a bright printed label.
    const studio=bottle||options.mode==='studio';
    const bg=[0,0,0];
    if(studio){
      const edge=[];
      for(let y=T;y<B;y++)for(let x=L;x<R;x+=y===T||y===B-1?1:Math.max(1,R-L-1)){
        const k=4*(y*w+x);
        if(data[k+3]>127)edge.push(k);
      }
      for(let c=0;c<3;c++){
        const values=edge.map(k=>data[k+c]).sort((a,b)=>a-b);
        bg[c]=values[edge.length>>1]??255;
      }
    }
    const skips=new Uint8Array(size);
    for(const [x,y] of omit)skips[py(y)*w+px(x)]=1;
    for(let i=0,j=0;i<size;i++,j+=4){
      if(studio){
        const r=data[j]-bg[0],g=data[j+1]-bg[1],b=data[j+2]-bg[2];
        tone[i]=Math.min(255,Math.max(Math.abs(r-g),Math.abs(g-b),Math.abs(b-r),Math.abs(r+2*g+b)/8));
      }else if(sample){
        const dr=data[j]-data[at],dg=data[j+1]-data[at+1],db=data[j+2]-data[at+2];
        tone[i]=Math.round(Math.sqrt(.32*dr*dr+.5*dg*dg+.18*db*db));
      }else tone[i]=(54*data[j]+183*data[j+1]+19*data[j+2]+128)>>8;
    }
    smooth(tone,w,h);
    let count=0;
    for(let y=T;y<B;y++)for(let i=y*w+L,end=y*w+R;i<end;i++){
      if(data[4*i+3]<32)continue;
      hist[tone[i]]++;count++;
    }
    const level=options.level??(sample?48:studio?46:between(hist,count));
    const selected=new Uint8Array(size);
    let bright=0,edge=0,rim=0;
    for(let y=T;y<B;y++)for(let x=L,i=y*w+L;x<R;x++,i++){
      if(data[4*i+3]<32)continue;
      const light=+(tone[i]>=level);
      bright+=light;
      if(x===L||x===R-1||y===T||y===B-1){edge+=light;rim++}
    }
    const auto=bright/Math.max(count,1)+2*edge/Math.max(rim,1)<=1.5?'light':'dark';
    const mode=sample?'sample':options.mode||auto;
    for(let y=T;y<B;y++)for(let i=y*w+L,end=y*w+R;i<end;i++){
      if(data[4*i+3]>=32&&((tone[i]>=level)===(mode==='light'||studio)))selected[i]=1;
    }

    // Four-way neighbours keep adjacent openings separate at a shared corner.
    const queue=new Int32Array(size),mask=new Uint8Array(size);
    const limit=Math.max(2,Math.ceil(boxSize*min/100));
    function paint(start,arr,from,to) {
      let n=1,border=false;queue[0]=start;arr[start]=to;
      for(let j=0;j<n;j++){
        const k=queue[j],x=k%w,y=(k/w)|0;
        if(x===L||x===R-1||y===T||y===B-1)border=true;
        if(x>L&&arr[k-1]===from){arr[k-1]=to;queue[n++]=k-1}
        if(x<R-1&&arr[k+1]===from){arr[k+1]=to;queue[n++]=k+1}
        if(y>T&&arr[k-w]===from){arr[k-w]=to;queue[n++]=k-w}
        if(y<B-1&&arr[k+w]===from){arr[k+w]=to;queue[n++]=k+w}
      }
      return {n,border};
    }
    let parts=0,biggest=0,removed=0;
    for(let i=0;i<size;i++){
      if(!selected[i])continue;
      const {n}=paint(i,selected,1,0);
      if(n<limit||largest&&n<=biggest)continue;
      if(omit.length){
        let skip=false;
        for(let j=0;j<n&&!skip;j++)skip=skips[queue[j]];
        if(skip){removed++;continue}
      }
      if(largest){mask.fill(0);parts=0}
      biggest=Math.max(n,biggest);parts++;
      if(fill==='hull')envelope(queue,n,w,mask);
      else for(let j=0;j<n;j++)mask[queue[j]]=255;
    }
    if(fill==='holes'&&parts)for(let y=T;y<B;y++)for(let i=y*w+L,end=y*w+R;i<end;i++){
      if(mask[i])continue;
      const {n,border}=paint(i,mask,0,1);
      if(!border)for(let j=0;j<n;j++)mask[queue[j]]=255;
    }
    const trimmed=bottle&&parts===1&&trimBottle(mask,data,w,h,L,T,R,B);
    let left=w,right=0,top=h,bottom=0,area=0;
    for(let i=0;i<size;i++){
      if(mask[i]<2||data[i*4+3]<32){mask[i]=0;continue}
      const x=i%w,y=(i/w)|0;
      left=Math.min(x,left);right=Math.max(x+1,right);
      top=Math.min(y,top);bottom=Math.max(y+1,bottom);area++;
    }
    const bounds=area?[left/w,top/h,right/w,bottom/h].map(x=>+x.toFixed(6)):null;
    let perimeter=0;
    for(let i=0;i<size;i++)if(mask[i]){
      const x=i%w;
      perimeter+=+(x===0||!mask[i-1]) + +(x===w-1||!mask[i+1]) + +(!mask[i-w]) + +(!mask[i+w]);
    }
    const percent=+(100*area/size).toFixed(3),density=area?perimeter/(4*Math.sqrt(area)):0;
    const review=[];
    if(!bounds)review.push('Empty cut. Pick another tone or move the level.');
    else {
      if(studio&&edge>rim/8)review.push('Check the background. Use a plain border around the pack.');
      if(percent>88)review.push('Little is left to reveal. Narrow the box or change the tone.');
      if(percent<1.6)review.push('Small detail. Watch for blur when enlarged.');
      if(density>7||parts>24)review.push('Many edges. Check for stray flecks on a phone.');
    }
    // Start the reveal in a tone from outside the cut. For a sampled
    // colour choose the opposite lightness. Hosts still own their text colours.
    const night=studio?bg[1]<128:sample?toneAt(at)>125:mode==='light';
    function toneAt(i){return (.21*data[i]+.72*data[i+1]+.07*data[i+2])}
    const base=[0,0,0];let pixels=0;
    for(let i=0;i<size;i+=5){
      const offset=4*i;
      if(mask[i]||data[offset+3]<128||night!==(toneAt(offset)<126))continue;
      for(let c=0;c<3;c++)base[c]+=data[offset+c];
      pixels++;
    }
    const paper='#'+base.map(sum=>{
      const v=pixels?sum/pixels:night?45:220;
      return Math.round(night ? .62*v : .52*v+.48*255).toString(16).padStart(2,'0');
    }).join('');
    const report={mode,level,min,box,fill,largest,parts,bounds,percent,paper,review};
    if(trimmed){
      report.trimmed=trimmed;
      review.push('Check the base. A possible shadow was trimmed on the '+trimmed+'. Compare with --mode studio --largest.');
    }
    if(omit.length){report.omit=omit;report.removed=removed}
    if(sample)report.sample=sample;
    return {mask,width:w,height:h,report};
  }

  function matte({mask,width,height}) {
    const el=document.createElement('canvas');
    el.width=width;el.height=height;
    const ctx=el.getContext('2d');
    const plane=ctx.createImageData(width,height);
    for(let i=0;i<mask.length;i++)plane.data[4*i+3]=mask[i];
    ctx.putImageData(plane,0,0);
    return el.toDataURL('image/png');
  }

  async function measure({src,options}) {
    const img=new Image();
    img.src=src;await img.decode();
    const p=pixels(img),output=cut(p,options);
    return {report:output.report,mask:matte(output),w:img.naturalWidth,h:img.naturalHeight};
  }
  return input?measure(input):{pixels,cut,matte};
}

// Pure-pixel refinement helpers (usable directly in Node with sharp raw RGBA buffers).

function channelMedian(values) {
  values.sort((a, b) => a - b);
  return values[values.length >> 1] ?? 0;
}

export function estimateEdgeBackground({ width: w, height: h, data }) {
  const patch = Math.max(1, Math.min(12, Math.floor(Math.min(w, h) / 4)));
  const corners = [
    [0, 0],
    [w - patch, 0],
    [0, h - patch],
    [w - patch, h - patch],
  ];
  const samples = [[], [], []];
  for (const [cx, cy] of corners) {
    for (let y = cy; y < cy + patch; y++) {
      for (let x = cx; x < cx + patch; x++) {
        const o = (y * w + x) * 4;
        if (data[o + 3] < 128) continue;
        samples[0].push(data[o]);
        samples[1].push(data[o + 1]);
        samples[2].push(data[o + 2]);
      }
    }
  }
  if (!samples[0].length) return [255, 255, 255];
  return [channelMedian(samples[0]), channelMedian(samples[1]), channelMedian(samples[2])];
}

function backgroundDistance(data, bg, n) {
  const dist = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    const chroma = Math.max(Math.abs(r - g), Math.abs(g - b), Math.abs(b - r)) * 0.6;
    const delta = Math.max(
      Math.abs(bg[0] - r),
      Math.abs(bg[1] - g),
      Math.abs(bg[2] - b),
    );
    dist[i] = Math.max(delta, chroma);
  }
  return dist;
}

function closeBinaryMask(src, w, h, radius = 2) {
  const n = w * h;
  const r2Max = radius * radius + 1;
  const step = (input, grow) => {
    const out = new Uint8Array(n);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let val = grow ? 0 : 1;
        for (let dy = -radius; dy <= radius && (grow ? !val : val); dy++) {
          for (let dx = -radius; dx <= radius; dx++) {
            if (dx * dx + dy * dy > r2Max) continue;
            const xx = x + dx;
            const yy = y + dy;
            const sample = xx < 0 || yy < 0 || xx >= w || yy >= h ? 0 : input[yy * w + xx];
            if (grow ? sample : !sample) {
              val = grow ? 1 : 0;
              break;
            }
          }
        }
        out[y * w + x] = val;
      }
    }
    return out;
  };
  return step(step(src, true), false);
}

// Flood smooth, neutral-chroma pixels reachable from the background in small tonal steps.
export function detectContactShade({ width: w, height: h, data }, bgMask, bg, options = {}) {
  const { tolerance = 28, spill = false } = options;
  const n = w * h;
  const maxChroma = spill ? 48 : 7;
  const maxDark = tolerance * 2.7;
  const shade = new Uint8Array(n);
  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;
  const darkOf = (i) => {
    const o = i * 4;
    return Math.max(0, bg[0] - data[o], bg[1] - data[o + 1], bg[2] - data[o + 2]);
  };
  const isNeutral = (i) => {
    const o = i * 4;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    return Math.max(r, g, b) - Math.min(r, g, b) < maxChroma;
  };
  for (let i = 0; i < n; i++) {
    if (bgMask[i]) queue[tail++] = i;
  }
  while (head < tail) {
    const i = queue[head++];
    const x = i % w;
    const y = (i / w) | 0;
    const di = darkOf(i);
    const neighbours = [
      x > 0 ? i - 1 : -1,
      x < w - 1 ? i + 1 : -1,
      y > 0 ? i - w : -1,
      y < h - 1 ? i + w : -1,
    ];
    for (const j of neighbours) {
      if (j < 0 || bgMask[j] || shade[j]) continue;
      if (!isNeutral(j)) continue;
      const dj = darkOf(j);
      if (dj <= maxDark && Math.abs(dj - di) < 4) {
        shade[j] = 1;
        queue[tail++] = j;
      }
    }
  }
  return shade;
}

// Distinguish genuine enclosed background openings (e.g. handles) from glossy highlights
// by checking whether pixels 3 px outside the region have strong contrast against the background.
export function detectRingHoles({ width: w, height: h, data }, bgMask, bg, options = {}) {
  const { tolerance = 28, minHoleRatio = 0.0004, ringOffset = 3, ringRatio = 2.3 } = options;
  const n = w * h;
  const dist = backgroundDistance(data, bg, n);
  const seen = new Uint8Array(n);
  const holesMask = new Uint8Array(n);
  const queue = new Int32Array(n);
  const minHole = Math.max(4, Math.round(n * minHoleRatio));
  const maxInnerDist = tolerance * 0.5;
  const maxMeanDist = tolerance * 0.25;
  const ringThreshold = tolerance * ringRatio;
  let holesDetected = 0;
  let highlightsKept = 0;
  const inComp = new Uint8Array(n);

  for (let start = 0; start < n; start++) {
    if (bgMask[start] || seen[start] || dist[start] > maxInnerDist) continue;
    const comp = [];
    let sum = 0;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    seen[start] = 1;
    while (head < tail) {
      const i = queue[head++];
      comp.push(i);
      sum += dist[i];
      const x = i % w;
      const y = (i / w) | 0;
      const neighbours = [
        x > 0 ? i - 1 : -1,
        x < w - 1 ? i + 1 : -1,
        y > 0 ? i - w : -1,
        y < h - 1 ? i + w : -1,
      ];
      for (const j of neighbours) {
        if (j >= 0 && !seen[j] && !bgMask[j] && dist[j] <= maxInnerDist) {
          seen[j] = 1;
          queue[tail++] = j;
        }
      }
    }
    if (comp.length < minHole) continue;
    if (sum / comp.length >= maxMeanDist) {
      highlightsKept++;
      continue;
    }
    for (const i of comp) inComp[i] = 1;
    let ringSum = 0;
    let ringCount = 0;
    for (const i of comp) {
      const x = i % w;
      const y = (i / w) | 0;
      const probes = [
        [x + ringOffset, y],
        [x - ringOffset, y],
        [x, y + ringOffset],
        [x, y - ringOffset],
      ];
      for (const [px, py] of probes) {
        if (px < 0 || py < 0 || px >= w || py >= h) continue;
        const j = py * w + px;
        if (!inComp[j] && !bgMask[j]) {
          ringSum += dist[j];
          ringCount++;
        }
      }
    }
    for (const i of comp) inComp[i] = 0;
    if (ringCount > 0 && ringSum / ringCount > ringThreshold) {
      holesDetected++;
      for (const i of comp) holesMask[i] = 1;
    } else {
      highlightsKept++;
    }
  }
  return { holesMask, holesDetected, highlightsKept };
}

function computeDistanceMaps(solid, w, h, maxOutDist) {
  const n = w * h;
  const distIn = new Uint8Array(n).fill(9);
  const queueIn = new Int32Array(n);
  let hIn = 0;
  let tIn = 0;
  for (let i = 0; i < n; i++) {
    if (!solid[i]) {
      distIn[i] = 0;
      queueIn[tIn++] = i;
    }
  }
  while (hIn < tIn) {
    const i = queueIn[hIn++];
    const d = distIn[i];
    if (d >= 3) continue;
    const x = i % w;
    const y = (i / w) | 0;
    if (x > 0 && distIn[i - 1] > d + 1) { distIn[i - 1] = d + 1; queueIn[tIn++] = i - 1; }
    if (x < w - 1 && distIn[i + 1] > d + 1) { distIn[i + 1] = d + 1; queueIn[tIn++] = i + 1; }
    if (y > 0 && distIn[i - w] > d + 1) { distIn[i - w] = d + 1; queueIn[tIn++] = i - w; }
    if (y < h - 1 && distIn[i + w] > d + 1) { distIn[i + w] = d + 1; queueIn[tIn++] = i + w; }
  }

  const distOut = new Float32Array(n).fill(1e9);
  const queueOut = new Int32Array(n);
  let hOut = 0;
  let tOut = 0;
  for (let i = 0; i < n; i++) {
    if (solid[i]) {
      distOut[i] = 0;
      queueOut[tOut++] = i;
    }
  }
  while (hOut < tOut) {
    const i = queueOut[hOut++];
    const d = distOut[i];
    if (d > maxOutDist) continue;
    const x = i % w;
    const y = (i / w) | 0;
    if (x > 0 && distOut[i - 1] > d + 1) { distOut[i - 1] = d + 1; queueOut[tOut++] = i - 1; }
    if (x < w - 1 && distOut[i + 1] > d + 1) { distOut[i + 1] = d + 1; queueOut[tOut++] = i + 1; }
    if (y > 0 && distOut[i - w] > d + 1) { distOut[i - w] = d + 1; queueOut[tOut++] = i - w; }
    if (y < h - 1 && distOut[i + w] > d + 1) { distOut[i + w] = d + 1; queueOut[tOut++] = i + w; }
  }
  return { distIn, distOut };
}

// Project edge pixels onto the background-to-interior RGB vector so anti-aliased rims
// keep foreground colour instead of showing a bright halo on dark grounds.
export function unmixRim({ width: w, height: h, data }, solid, bg, options = {}) {
  const { contactShadow = false, shadowRadius = 90 } = options;
  const n = w * h;
  const { distIn, distOut } = computeDistanceMaps(solid, w, h, shadowRadius);
  const out = new Uint8Array(n * 4);
  const naive = new Uint8Array(n * 4);
  const bgLuma = Math.max(1, bg[1]);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const o = i * 4;
      const cr = data[o];
      const cg = data[o + 1];
      const cb = data[o + 2];
      const isRim = solid[i] ? distIn[i] <= 3 : distOut[i] <= 2;

      if (!isRim) {
        if (solid[i]) {
          out[o] = naive[o] = cr;
          out[o + 1] = naive[o + 1] = cg;
          out[o + 2] = naive[o + 2] = cb;
          out[o + 3] = naive[o + 3] = 255;
        } else if (contactShadow && distOut[i] < shadowRadius) {
          const dk = Math.max(0, bg[0] - cr, bg[1] - cg, bg[2] - cb) - 2;
          if (dk > 0) {
            const alpha = Math.round(Math.min(255, (dk / bgLuma) * 255) * (1 - distOut[i] / shadowRadius));
            out[o + 3] = alpha;
            naive[o + 3] = alpha;
          }
        }
        continue;
      }

      let fr = 0;
      let fg = 0;
      let fb = 0;
      let cnt = 0;
      for (let dy = -6; dy <= 6; dy++) {
        for (let dx = -6; dx <= 6; dx++) {
          const r2 = dx * dx + dy * dy;
          if (r2 < 4 || r2 > 36) continue;
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const idx = yy * w + xx;
          if (solid[idx] && distIn[idx] > 3) {
            const k = idx * 4;
            fr += data[k];
            fg += data[k + 1];
            fb += data[k + 2];
            cnt++;
          }
        }
      }

      if (!cnt) {
        if (solid[i]) {
          out[o] = naive[o] = cr;
          out[o + 1] = naive[o + 1] = cg;
          out[o + 2] = naive[o + 2] = cb;
          out[o + 3] = naive[o + 3] = 255;
        }
        continue;
      }

      fr /= cnt;
      fg /= cnt;
      fb /= cnt;
      const bfr = bg[0] - fr;
      const bfg = bg[1] - fg;
      const bfb = bg[2] - fb;
      const bcr = bg[0] - cr;
      const bcg = bg[1] - cg;
      const bcb = bg[2] - cb;
      const len2 = bfr * bfr + bfg * bfg + bfb * bfb;
      let a = len2 > 400
        ? (bcr * bfr + bcg * bfg + bcb * bfb) / len2
        : Math.max(bcr, bcg, bcb) / Math.max(8, Math.max(bfr, bfg, bfb));
      a = Math.max(0, Math.min(1, a));
      if (solid[i] && distIn[i] >= 3) a = Math.max(a, 0.6);
      if (a < 0.02) continue;

      const alphaByte = Math.round(a * 255);
      naive[o] = cr;
      naive[o + 1] = cg;
      naive[o + 2] = cb;
      naive[o + 3] = alphaByte;

      const ur = bg[0] - bcr / a;
      const ug = bg[1] - bcg / a;
      const ub = bg[2] - bcb / a;
      const mix = (u, f) => Math.round(Math.max(0, Math.min(255, a > 0.85 ? u : f + (u - f) * a)));
      out[o] = mix(ur, fr);
      out[o + 1] = mix(ug, fg);
      out[o + 2] = mix(ub, fb);
      out[o + 3] = alphaByte;
    }
  }
  return { width: w, height: h, data: out, background: bg, naiveData: naive };
}

// Quantify bright fringe remaining on semi-transparent rim pixels relative to the opaque interior edge.
export function computeHaloScore({ width: w, height: h, data }) {
  let excess = 0;
  let count = 0;
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]];
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const o = (y * w + x) * 4;
      const a = data[o + 3];
      if (a < 40 || a > 215) continue;
      let inner = -1;
      for (const [dx, dy] of dirs) {
        const xx = x + dx;
        const yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const k = (yy * w + xx) * 4;
        if (data[k + 3] === 255) {
          inner = k;
          break;
        }
      }
      if (inner < 0) continue;
      const rimLuma = (data[o] + data[o + 1] + data[o + 2]) / 3;
      const innerLuma = (data[inner] + data[inner + 1] + data[inner + 2]) / 3;
      excess += Math.max(0, rimLuma - innerLuma - 12);
      count++;
    }
  }
  return count ? +(excess / count).toFixed(2) : 0;
}

function alphaBounds({ width: w, height: h, data }, threshold) {
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  let area = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = data[(y * w + x) * 4 + 3];
      if (a >= threshold) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
      if (a > 128) area++;
    }
  }
  return x1 < 0 ? null : { x0, y0, x1: x1 + 1, y1: y1 + 1, area };
}

function resamplePremultiplied(img, sx, sy, sw, sh, dw, dh) {
  const { width: w, height: h, data } = img;
  const lanczos3 = (x) => {
    if (x === 0) return 1;
    if (Math.abs(x) >= 3) return 0;
    return (3 * Math.sin(Math.PI * x) * Math.sin((Math.PI * x) / 3)) / (Math.PI * Math.PI * x * x);
  };
  const tapsFor = (srcLen, dstLen, start, span) => {
    const ratio = span / dstLen;
    const scale = Math.max(1, ratio);
    const support = 3 * scale;
    const taps = [];
    for (let d = 0; d < dstLen; d++) {
      const center = start + (d + 0.5) * ratio - 0.5;
      const lo = Math.floor(center - support);
      const hi = Math.ceil(center + support);
      const entries = [];
      let total = 0;
      for (let k = lo; k <= hi; k++) {
        const wt = lanczos3((k - center) / scale);
        if (wt) {
          entries.push([Math.min(srcLen - 1, Math.max(0, k)), wt]);
          total += wt;
        }
      }
      taps.push(entries.map(([k, wt]) => [k, wt / (total || 1)]));
    }
    return taps;
  };

  const tx = tapsFor(w, dw, sx, sw);
  const ty = tapsFor(h, dh, sy, sh);
  const rowsNeeded = new Set(ty.flatMap((t) => t.map(([k]) => k)));
  const mid = new Map();
  for (const y of rowsNeeded) {
    const row = new Float32Array(dw * 4);
    for (let x = 0; x < dw; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (const [k, wt] of tx[x]) {
        const o = (y * w + k) * 4;
        const alpha = data[o + 3] / 255;
        r += data[o] * alpha * wt;
        g += data[o + 1] * alpha * wt;
        b += data[o + 2] * alpha * wt;
        a += alpha * wt;
      }
      row[x * 4] = r;
      row[x * 4 + 1] = g;
      row[x * 4 + 2] = b;
      row[x * 4 + 3] = a;
    }
    mid.set(y, row);
  }
  const out = new Uint8Array(dw * dh * 4);
  for (let y = 0; y < dh; y++) {
    for (let x = 0; x < dw; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (const [k, wt] of ty[y]) {
        const row = mid.get(k);
        r += row[x * 4] * wt;
        g += row[x * 4 + 1] * wt;
        b += row[x * 4 + 2] * wt;
        a += row[x * 4 + 3] * wt;
      }
      const o = (y * dw + x) * 4;
      a = Math.max(0, Math.min(1, a));
      out[o + 3] = Math.round(a * 255);
      if (a > 1e-4) {
        out[o] = Math.max(0, Math.min(255, Math.round(r / a)));
        out[o + 1] = Math.max(0, Math.min(255, Math.round(g / a)));
        out[o + 2] = Math.max(0, Math.min(255, Math.round(b / a)));
      }
    }
  }
  return out;
}

// Centre the cutout on a square canvas with balanced optical weight (dense shapes sit
// slightly smaller than airy silhouettes so a set reads at consistent visual scale).
export function opticalFit(img, { size = 1024, pad = 0.1 } = {}) {
  const ob = alphaBounds(img, 128);
  const all = alphaBounds(img, 6);
  if (!ob) throw new Error('Nothing left after cutout refinement.');
  const target = size * (1 - 2 * pad);
  const side = Math.max(ob.x1 - ob.x0, ob.y1 - ob.y0);
  const optical = Math.sqrt(side * Math.sqrt(ob.area / 0.7));
  const scale = Math.min(target / side, target / optical);
  const cx = (ob.x0 + ob.x1) / 2;
  const cy = (ob.y0 + ob.y1) / 2;
  const half = size / 2 / scale;
  const data = resamplePremultiplied(img, cx - half, cy - half, half * 2, half * 2, size, size);
  return {
    width: size,
    height: size,
    data,
    scale: +scale.toFixed(5),
    fill: +((side * scale) / size).toFixed(4),
    optical: +optical.toFixed(2),
    shadowClipped: Boolean(all && (all.y1 - cy) * scale > size / 2),
  };
}

// Composite an RGBA cutout onto near-black, mid-grey, and white panels side by side.
export function buildCheckStrip(img) {
  const { width: w, height: h, data } = img;
  const grounds = [
    [17, 17, 19],
    [128, 128, 132],
    [255, 255, 255],
  ];
  const out = new Uint8Array(w * 3 * h * 4);
  for (let k = 0; k < grounds.length; k++) {
    const bg = grounds[k];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const s = (y * w + x) * 4;
        const d = (y * w * 3 + k * w + x) * 4;
        const a = data[s + 3] / 255;
        out[d] = Math.round(data[s] * a + bg[0] * (1 - a));
        out[d + 1] = Math.round(data[s + 1] * a + bg[1] * (1 - a));
        out[d + 2] = Math.round(data[s + 2] * a + bg[2] * (1 - a));
        out[d + 3] = 255;
      }
    }
  }
  return { width: w * 3, height: h, data: out };
}

// Feather alpha only along the outer boundary (0 < dist <= fadePx) while leaving
// deep interior pixels untouched and transparent background strictly 0.
export function applyEdgeFade(rgba, width, height, fadePx) {
  const fade = Number(fadePx);
  if (!Number.isFinite(fade) || fade <= 0 || width <= 0 || height <= 0) return rgba;
  const n = width * height;
  const dist = new Float32Array(n);
  const inf = fade + 2;
  for (let i = 0; i < n; i++) {
    dist[i] = rgba[i * 4 + 3] <= 12 ? 0 : inf;
  }
  const diag = Math.SQRT2;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      let d = dist[i];
      if (d === 0) continue;
      if (x > 0) d = Math.min(d, dist[i - 1] + 1);
      if (y > 0) {
        d = Math.min(d, dist[i - width] + 1);
        if (x > 0) d = Math.min(d, dist[i - width - 1] + diag);
        if (x < width - 1) d = Math.min(d, dist[i - width + 1] + diag);
      }
      dist[i] = d;
    }
  }
  for (let y = height - 1; y >= 0; y--) {
    for (let x = width - 1; x >= 0; x--) {
      const i = y * width + x;
      let d = dist[i];
      if (d === 0) continue;
      if (x < width - 1) d = Math.min(d, dist[i + 1] + 1);
      if (y < height - 1) {
        d = Math.min(d, dist[i + width] + 1);
        if (x < width - 1) d = Math.min(d, dist[i + width + 1] + diag);
        if (x > 0) d = Math.min(d, dist[i + width - 1] + diag);
      }
      dist[i] = d;
    }
  }
  for (let i = 0; i < n; i++) {
    const d = dist[i];
    const o = i * 4;
    if (d === 0) {
      rgba[o + 3] = 0;
    } else if (d <= fade) {
      const t = Math.min(1, Math.max(0, d / fade));
      const factor = t * t * (3 - 2 * t);
      rgba[o + 3] = Math.round(rgba[o + 3] * factor);
    }
  }
  return rgba;
}

async function decodeRgbaImage(input, targetSize = null) {
  if (input && typeof input === 'object' && !Buffer.isBuffer(input) && !(input instanceof Uint8Array) && input.data) {
    return { width: input.width, height: input.height, data: input.data };
  }
  const sharp = (await import('sharp')).default;
  let pipeline = sharp(input).ensureAlpha();
  if (targetSize) {
    pipeline = pipeline.resize(targetSize.width, targetSize.height, { fit: 'fill' });
  }
  const { data, info } = await pipeline.raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data };
}

// Compare two same-dimension cutout PNGs without resizing so alpha/halo metrics remain exact.
export async function computeCutoutPairDiff(bufA, bufB, { diffAlphaThreshold = 8 } = {}) {
  const a = await decodeRgbaImage(bufA);
  const b = await decodeRgbaImage(bufB);
  if (a.width !== b.width || a.height !== b.height) {
    throw new Error(`Cutout pair dimensions must match (${a.width}x${a.height} vs ${b.width}x${b.height}).`);
  }
  const n = a.width * a.height;
  let sumAlphaDiff = 0;
  let changedAlphaCount = 0;
  let sumSqRgb = 0;
  let activePixels = 0;
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const aA = a.data[o + 3];
    const aB = b.data[o + 3];
    const dA = Math.abs(aA - aB);
    sumAlphaDiff += dA;
    if (dA > diffAlphaThreshold) changedAlphaCount++;
    if (aA > 0 || aB > 0) {
      const dr = a.data[o] - b.data[o];
      const dg = a.data[o + 1] - b.data[o + 1];
      const db = a.data[o + 2] - b.data[o + 2];
      sumSqRgb += dr * dr + dg * dg + db * db;
      activePixels++;
    }
  }
  const haloScoreA = computeHaloScore(a);
  const haloScoreB = computeHaloScore(b);
  return {
    width: a.width,
    height: a.height,
    meanAlphaDiff: +(sumAlphaDiff / Math.max(1, n)).toFixed(4),
    changedAlphaPct: +((changedAlphaCount / Math.max(1, n)) * 100).toFixed(3),
    rmseRgb: activePixels ? +Math.sqrt(sumSqRgb / (activePixels * 3)).toFixed(3) : 0,
    haloDelta: +(haloScoreB - haloScoreA).toFixed(2),
    haloScoreA,
    haloScoreB,
  };
}

// Render a 4-panel horizontal proof strip PNG:
// Baseline A | Current B | Alpha Delta Heatmap (cyan = added, amber = eroded) | Checkerboard Composite B.
export async function buildPairStrip(bufA, bufB, _diffStats = null) {
  const aRaw = await decodeRgbaImage(bufA);
  const bRaw = await decodeRgbaImage(bufB);
  if (aRaw.width !== bRaw.width || aRaw.height !== bRaw.height) {
    throw new Error(`Cutout pair dimensions must match (${aRaw.width}x${aRaw.height} vs ${bRaw.width}x${bRaw.height}).`);
  }
  const maxPanelW = 480;
  const scale = Math.min(1, maxPanelW / Math.max(1, aRaw.width));
  const w = Math.max(1, Math.round(aRaw.width * scale));
  const h = Math.max(1, Math.round(aRaw.height * scale));
  const a = scale < 1 ? await decodeRgbaImage(bufA, { width: w, height: h }) : aRaw;
  const b = scale < 1 ? await decodeRgbaImage(bufB, { width: w, height: h }) : bRaw;

  const stripW = w * 4;
  const out = new Uint8Array(stripW * h * 4);
  const baseBg = [24, 24, 28];
  const heatBg = [17, 17, 19];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const s = (y * w + x) * 4;
      const aA = a.data[s + 3] / 255;
      const aB = b.data[s + 3] / 255;

      // Panel 0: Baseline A on dark slate.
      const d0 = (y * stripW + x) * 4;
      out[d0] = Math.round(a.data[s] * aA + baseBg[0] * (1 - aA));
      out[d0 + 1] = Math.round(a.data[s + 1] * aA + baseBg[1] * (1 - aA));
      out[d0 + 2] = Math.round(a.data[s + 2] * aA + baseBg[2] * (1 - aA));
      out[d0 + 3] = 255;

      // Panel 1: Current B on dark slate.
      const d1 = (y * stripW + w + x) * 4;
      out[d1] = Math.round(b.data[s] * aB + baseBg[0] * (1 - aB));
      out[d1 + 1] = Math.round(b.data[s + 1] * aB + baseBg[1] * (1 - aB));
      out[d1 + 2] = Math.round(b.data[s + 2] * aB + baseBg[2] * (1 - aB));
      out[d1 + 3] = 255;

      // Panel 2: Alpha delta heatmap (cyan = added alpha, amber = eroded alpha).
      const d2 = (y * stripW + w * 2 + x) * 4;
      const delta = b.data[s + 3] - a.data[s + 3];
      if (delta > 0) {
        const k = Math.min(1, delta / 128);
        out[d2] = Math.round(heatBg[0] * (1 - k) + 34 * k);
        out[d2 + 1] = Math.round(heatBg[1] * (1 - k) + 211 * k);
        out[d2 + 2] = Math.round(heatBg[2] * (1 - k) + 238 * k);
      } else if (delta < 0) {
        const k = Math.min(1, -delta / 128);
        out[d2] = Math.round(heatBg[0] * (1 - k) + 245 * k);
        out[d2 + 1] = Math.round(heatBg[1] * (1 - k) + 158 * k);
        out[d2 + 2] = Math.round(heatBg[2] * (1 - k) + 11 * k);
      } else {
        const luma = (b.data[s] * 0.299 + b.data[s + 1] * 0.587 + b.data[s + 2] * 0.114) * aB * 0.28;
        out[d2] = Math.round(Math.min(255, heatBg[0] + luma));
        out[d2 + 1] = Math.round(Math.min(255, heatBg[1] + luma));
        out[d2 + 2] = Math.round(Math.min(255, heatBg[2] + luma));
      }
      out[d2 + 3] = 255;

      // Panel 3: Checkerboard composite B.
      const d3 = (y * stripW + w * 3 + x) * 4;
      const checker = ((Math.floor(x / 12) + Math.floor(y / 12)) & 1) === 0 ? 216 : 164;
      out[d3] = Math.round(b.data[s] * aB + checker * (1 - aB));
      out[d3 + 1] = Math.round(b.data[s + 1] * aB + checker * (1 - aB));
      out[d3 + 2] = Math.round(b.data[s + 2] * aB + checker * (1 - aB));
      out[d3 + 3] = 255;
    }
  }

  const sharp = (await import('sharp')).default;
  return sharp(Buffer.from(out.buffer, out.byteOffset, out.byteLength), {
    raw: { width: stripW, height: h, channels: 4 },
  }).png().toBuffer();
}

// Full pure-pixel cutout refinement pipeline on top of an RGBA image and its binary/alpha mask.
export function refineCutout(img, rawMask, options = {}) {
  const {
    defringe = true,
    holeCheck = true,
    contactShadow = false,
    shadowSpill = false,
    tolerance = 28,
    minHoleRatio = 0.0004,
    ringOffset = 3,
    ringRatio = 2.3,
    opticalSize = null,
    pad = 0.1,
    closeRadius = 2,
    edgeFadePx = 0,
  } = options;
  const normalizedEdgeFade = Number.isFinite(Number(edgeFadePx))
    ? Math.max(0, Math.min(32, Number(edgeFadePx)))
    : 0;

  const { width: w, height: h, data } = img;
  const n = w * h;
  const bg = options.background ?? estimateEdgeBackground(img);
  const bgMask = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (rawMask[i] < 128) bgMask[i] = 1;
  }

  let holesDetected = 0;
  let highlightsKept = 0;
  if (holeCheck) {
    const holeResult = detectRingHoles(img, bgMask, bg, { tolerance, minHoleRatio, ringOffset, ringRatio });
    holesDetected = holeResult.holesDetected;
    highlightsKept = holeResult.highlightsKept;
    for (let i = 0; i < n; i++) {
      if (holeResult.holesMask[i]) bgMask[i] = 1;
    }
  }

  if (contactShadow) {
    const shade = detectContactShade(img, bgMask, bg, { tolerance, spill: shadowSpill });
    for (let i = 0; i < n; i++) {
      if (shade[i]) bgMask[i] = 1;
    }
  }

  const obj = new Uint8Array(n);
  for (let i = 0; i < n; i++) obj[i] = bgMask[i] ? 0 : 1;
  const solid = closeRadius > 0 ? closeBinaryMask(obj, w, h, closeRadius) : obj;

  let cutout;
  let haloBefore = 0;
  let haloAfter = 0;
  if (defringe) {
    const unmixed = unmixRim(img, solid, bg, { contactShadow });
    haloBefore = computeHaloScore({ width: w, height: h, data: unmixed.naiveData });
    haloAfter = computeHaloScore({ width: w, height: h, data: unmixed.data });
    cutout = { width: w, height: h, data: unmixed.data };
  } else {
    const direct = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
      const o = i * 4;
      if (solid[i]) {
        direct[o] = data[o];
        direct[o + 1] = data[o + 1];
        direct[o + 2] = data[o + 2];
        direct[o + 3] = 255;
      }
    }
    cutout = { width: w, height: h, data: direct };
    haloBefore = computeHaloScore(cutout);
    haloAfter = haloBefore;
  }

  let scale = null;
  let shadowClipped = false;
  let optical = null;
  if (opticalSize !== null && opticalSize !== undefined) {
    const fitted = opticalFit(cutout, { size: opticalSize, pad });
    cutout = { width: fitted.width, height: fitted.height, data: fitted.data };
    scale = fitted.scale;
    shadowClipped = fitted.shadowClipped;
    optical = fitted.optical;
  }

  if (normalizedEdgeFade > 0) {
    applyEdgeFade(cutout.data, cutout.width, cutout.height, normalizedEdgeFade);
  }

  return {
    cutout,
    background: bg,
    haloBefore,
    haloScore: haloAfter,
    holesDetected,
    highlightsKept,
    scale,
    optical,
    shadowClipped,
    edgeFadePx: normalizedEdgeFade,
  };
}
