// Snell's law through a rounded bevel. Cache only maps still in use.
// RGB dispersion is limited to small foreground controls and selected artwork.
const ns = 'http://www.w3.org/2000/svg';
export function createOptics() {
  const bank = document.createElementNS(ns,'svg');
  bank.setAttribute('aria-hidden','true');
  bank.style.cssText = 'position:fixed;width:0;height:0;pointer-events:none';
  document.body.append(bank);
  const maps = new Map();
  let serial = 0;

  function build(width,height,radius,edge,ior,travel,split) {
    const canvas = document.createElement('canvas');
    const ratio = Math.min(1, 2048 / width, 256 / height);
    const w = canvas.width = Math.ceil(width*ratio);
    const h = canvas.height = Math.ceil(height*ratio);
    const ctx = canvas.getContext('2d');
    const pixels = ctx.createImageData(w,h);
    const data = pixels.data;
    const r = Math.min(radius,width/2,height/2);
    const lip = Math.min(edge,r);
    for(let j=0; j<h; j++) {
      const y = (j+.5)*height/h;
      const dy = y - Math.max(r,Math.min(height-r,y));
      for(let i=0; i<w; i++) {
        const x = (i+.5)*width/w;
        const dx = x - Math.max(r,Math.min(width-r,x));
        const l = Math.hypot(dx,dy);
        const t = Math.min(1,Math.max(0,1-(r-l)/lip));
        const incident = Math.asin(t);
        const refracted = Math.asin(t/ior);
        const shift = 127*Math.sin(incident-refracted)/(l||1);
        const pos = 4*(j*w+i);
        data[pos] = 128-dx*shift;
        data[pos+1] = 128-dy*shift;
        // Schlick reflectance, strongest near grazing incidence.
        const f0 = ((ior-1)/(ior+1))**2;
        data[pos+2] = 255*(f0+(1-f0)*(1-Math.cos(incident))**5);
        data[pos+3] = 255;
      }
    }
    ctx.putImageData(pixels,0,0);
    const filter = document.createElementNS(ns,'filter');
    filter.id = 'sdl-optic-' + (++serial);
    for(const [attr,value] of Object.entries({x:0,y:0,width:'100%',height:'100%','color-interpolation-filters':'sRGB'}))
      filter.setAttribute(attr,value);
    const displace = (scale,result) => '<feDisplacementMap in="SourceGraphic" in2="normal" scale="'+scale+'" xChannelSelector="R" yChannelSelector="G" result="'+result+'"/>';
    let pipeline = '<feImage href="'+canvas.toDataURL()+'" width="100%" height="100%" preserveAspectRatio="none" result="normal"/>';
    if(split) {
      for(let i=0; i<3; i++){
        const matrix = Array.from({length:20},(_,k)=>+(k===i*6||k===18));
        pipeline += displace(travel+(i-1)*split,'bent'+i) +
          '<feColorMatrix in="bent'+i+'" values="'+matrix.join(' ')+'" result="c'+i+'"/>';
      }
      pipeline += '<feBlend in="c0" in2="c1" mode="screen" result="rg"/><feBlend in="rg" in2="c2" mode="screen" result="bent"/>';
    } else pipeline += displace(travel,'bent');
    pipeline += '<feColorMatrix in="normal" values="0 0 0 0 .86 0 0 0 0 1 0 0 0 0 .97 0 0 .65 0 -.026" result="reflection"/><feComposite in="reflection" in2="bent" operator="over"/>';
    filter.innerHTML = pipeline;
    bank.append(filter);
    return filter;
  }

  const selector = 'header.dark,.hero-rank-badge,.stat-pill,.search-bar,.mobile-tab-switcher,.list td.level.active button,.list td.level button:hover,.roulette-card--active .roulette-card__bg';
  const observed = new Set();
  const resize = new ResizeObserver(schedule);
  let timer;
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(refresh,65);
  }
  function refresh() {
    const enabled = !document.body.hasAttribute('data-simple') && document.body.hasAttribute('data-liquid-glass');
    const nodes = new Set(enabled ? document.querySelectorAll(selector) : []);
    const used = new Set();
    const jobs = [];
    for(const node of nodes) {
      const w=node.offsetWidth, h=node.offsetHeight;
      if(!w || !h) { nodes.delete(node); continue; }
      const css=getComputedStyle(node);
      const value = name => parseFloat(css.getPropertyValue('--lg-'+name));
      const radius = parseFloat(css.borderTopLeftRadius)||18;
      const options = [w,h,radius,value('curve'),value('ior'),value('depth'),value('dispersion')];
      if(!options.every(Number.isFinite)) continue;
      const key = options.join(':');
      used.add(key);
      jobs.push({node,key,options});
    }
    for(const node of observed) if(!nodes.has(node)) {
      resize.unobserve(node);
      observed.delete(node);
      node.style.removeProperty('--lg-map');
      node.style.removeProperty('--thumb');
      node.removeAttribute('data-optic');
    }
    for(const {node,key,options} of jobs) {
      if(!maps.has(key)) {
        try {
          maps.set(key,build(...options));
        } catch {
          document.body.setAttribute('data-simple','');
          refresh();
          return;
        }
      }
      if(!observed.has(node)) { resize.observe(node); observed.add(node); }
      if(node.matches('.list td.level button')) node.style.setProperty('--thumb',node.style.backgroundImage);
      node.style.setProperty('--lg-map','url("#'+maps.get(key).id+'")');
      node.dataset.optic='';
    }
    for(const [key,filter] of maps) if(!used.has(key)) {
      filter.remove();
      maps.delete(key);
    }
  }

  return {
    schedule,
    dispose() {
      clearTimeout(timer);
      resize.disconnect();
      for(const node of observed) {
        node.style.removeProperty('--lg-map');
        node.style.removeProperty('--thumb');
        node.removeAttribute('data-optic');
      }
      bank.remove();
    },
  };
}
