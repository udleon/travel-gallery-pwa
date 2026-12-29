// Travel Gallery demo. Only consumes same-origin pages and previews.
(() => {
  'use strict';
  if (!['127.0.0.1','localhost','[::1]'].includes(location.hostname) || top !== self || window.__journeyScene) return;
  window.__journeyScene = true;
  const all = (node,sel) => [...node.querySelectorAll(sel)];
  const el = (tag, cls, title) => {
    const n = document.createElement(tag);
    if(cls) n.className=cls;
    if(title) n.textContent=title;
    return n;
  };
  const imgPath = /^\/media\/media-[a-f0-9]{64}\/thumb$/;
  // Parse plain, server-serialized camera fields as data only. The visible thumbnail list is authoritative.
  // If serialization changes, the gallery and place navigation still work.
  function getMetadata(doc) {
    const map = new Map();
    let chunks='';
    for(const s of all(doc,'script:not([src])')) {
      const m=s.textContent.trim().match(/^self\.__next_f\.push\((\[1,.*\])\);?$/s);
      if(!m) continue;
      try {const item=JSON.parse(m[1])[1]; if(typeof item==='string') chunks+=item;} catch{}
    }
    for(const line of chunks.split('\n')){
      if(!line.includes('"photos":')) continue;
      try{
        // Trip and place panels nest their serialized photo lists at different levels.
        const pending=[JSON.parse(line.slice(line.indexOf(':')+1))];
        while(pending.length){
          const item=pending.pop();
          if(!item || typeof item!=='object') continue;
          if(Array.isArray(item.photos)){
            for(const p of item.photos) if(p?.kind==='photo' && imgPath.test(p.thumbnail)) map.set(p.thumbnail,p);
          }else for(const child of Object.values(item)) if(child && typeof child==='object') pending.push(child);
        }
      } catch{}
    }
    return map;
  }
  async function page(path,signal){
    if(!/^\/(trip\/[a-z0-9-]+|country\/[a-z0-9-]+\/[a-z0-9-]+)$/.test(path)) throw Error('route');
    const r=await fetch(path,{cache:'no-store',credentials:'same-origin',redirect:'error',signal,headers:{Accept:'text/html'}});
    if(!r.ok) throw Error('offline');
    // DOMParser may fetch assets in some WebKit releases. A detached template keeps them inert.
    const t=el('template');
    t.innerHTML=await r.text();
    return t.content;
  }
  // A place panel has its own thumbnail list and no journey-row or trip slug.
  // Keep its order and scope, even on a client-side map navigation.
  function readPlace(panel){
    const zh=panel.querySelector('header h1')?.textContent.trim()||panel.getAttribute('aria-label')||'地点相册';
    const name=panel.querySelector('header h1+p')?.textContent.trim()||'旅行相册';
    const metadata=getMetadata(document);
    const p={zh,en:'',frames:[]};
    for(const b of all(panel,'[aria-label="Album thumbnails"] button')){
      const thumb=b.querySelector('img')?.getAttribute('src')||'';
      if(!imgPath.test(thumb)) continue;
      const info=metadata.get(thumb)||{};
      const title=b.getAttribute('aria-label')?.replace(/^Preview /,'')||info.title||zh;
      p.frames.push({thumb,src:thumb.replace(/thumb$/,'large'),title,info,place:p});
    }
    if(!p.frames.length) throw Error('empty place');
    p.cover=p.frames[0];
    return {local:true,title:name,cities:[{zh:name,en:'',places:[p],frames:p.frames}]};
  }
  // Fill in missing EXIF for client navigation without blocking the first image.
  async function fillPlaceMetadata(index,signal){
    const frames=index.cities[0].frames;
    if(frames.every(f=>f.info.takenAt)) return;
    const slug=new URLSearchParams(location.search).get('place');
    if(!/^\/country\/[a-z0-9-]+\/[a-z0-9-]+$/.test(location.pathname) || !slug || !/^[a-z0-9-]+$/.test(slug)) return;
    try{
      const url=location.pathname+'?place='+slug+'&view=photos';
      const r=await fetch(url,{cache:'no-store',credentials:'same-origin',redirect:'error',signal,headers:{Accept:'text/html'}});
      if(!r.ok || signal.aborted) return;
      const t=el('template');t.innerHTML=await r.text();
      if(signal.aborted || album!==index || !sc.open) return;
      const fields=getMetadata(t.content);
      for(const f of frames) if(fields.has(f.thumb)) f.info=fields.get(f.thumb);
      label('time',dateOf(frame));
      if(popup.open) updateDetails();
      schedule();
    }catch{} // A missing optional field must not prevent viewing the local selection.
  }
  async function readTrip(path,signal){
    const doc=await page(path,signal);
    const metadata=getMetadata(doc);
    const names=all(doc,'.trip-veil ol a[href^="/country/"]').map(a=>a.getAttribute('href')).filter(x=>/^\/country\/[^/]+\/[^/]+$/.test(x));
    const cities=[];
    for(let i=0;i<names.length;i+=3) {
      const pages=await Promise.all(names.slice(i,i+3).map(p=>page(p,signal)));
      for(const d of pages){
        const zh=d.querySelector('h1')?.textContent.trim(), en=d.querySelector('h1+p')?.textContent.split(' · ')[0].trim()||zh;
        const places=all(d,'a[href*="?place="]').map(a=>({
          zh:a.querySelector('span')?.textContent.trim(),en:a.querySelector('span:last-child')?.textContent.trim(),frames:[]
        })).filter(p=>p.zh && p.en);
        if(en && places.length) cities.push({en,zh,places});
      }
    }
    const list=cities.flatMap(c=>c.places), other={en:'',zh:'其他地点',places:[]};
    for(const b of all(doc,'[aria-label="Album thumbnails"] button')){
      const thumb=b.querySelector('img')?.getAttribute('src')||'';
      if(!imgPath.test(thumb)) continue;
      const info=metadata.get(thumb)||{};
      const title=b.getAttribute('aria-label')?.replace(/^Preview /,'')||info.title||'照片';
      const hits=list.filter(p=>p.zh===title || title.startsWith(p.zh+' · '));
      let place=hits.find(p=>p.en===info.place) || hits.find(p=>p.zh===title) || (hits.length===1 ? hits[0] : null);
      if(!place) {
        place=other.places.find(p=>p.zh===title);
        if(!place){place={zh:title,en:info.place||'',frames:[]};other.places.push(place);}
      }
      place.frames.push({thumb,src:thumb.replace(/thumb$/,'large'),title,info});
    }
    if(other.places.length) cities.push(other);
    for(const c of cities){
      c.places=c.places.filter(p=>p.frames.length);
      for(const p of c.places) {
        p.cover=p.frames.find(f=>f.info.width>=f.info.height*1.2 && f.info.width<f.info.height*2.25)||p.frames[0];
        for(const f of p.frames) f.place=p;
      }
      c.frames=c.places.flatMap(p=>p.frames);
    }
    const valid=cities.filter(c=>c.frames.length);
    if(!valid.length) throw Error('no gallery');
    return {cities:valid,title:doc.querySelector('.trip-veil')?.getAttribute('aria-label')||'旅行相册'};
  }
  // Use the current private directory, in its displayed order. Never add sample trips.
  function homeTrips(){
    const paths=all(document,'a.journey-row').filter(a=>imgPath.test(a.querySelector('img')?.getAttribute('src')||''))
      .map(a=>a.getAttribute('href')).filter(path=>/^\/trip\/[a-z0-9-]+$/.test(path));
    return [...new Set(paths)];
  }
  async function readHome(paths,signal){
    // Limit simultaneous requests over the private connection. Keep city groups
    // separate for each trip, even when the same place was visited twice.
    const trips=new Array(paths.length);
    let next=0;
    async function worker(){
      while(next<paths.length && !signal.aborted){
        const i=next++;
        trips[i]=await readTrip(paths[i],signal);
        if(signal.aborted)return;
      }
    }
    await Promise.all([worker(),worker()]);
    if(signal.aborted)throw Error('cancelled');
    const cities=trips.flatMap(t=>t.cities.map(c=>({...c,tripTitle:t.title})));
    return {cities,title:'全部行程',home:true};
  }
  // One in-memory, owner-only index. Never persist GPS, pixels or EXIF.
  const memo={
    read(k){try{return sessionStorage.getItem('journey:v11:'+k)}catch{return null}},
    save(k,v){try{sessionStorage.setItem('journey:v11:'+k,v)}catch{}}
  };
  let cached,fetching;
  function directory() {
    if(cached)return Promise.resolve(cached);
    if(!fetching){
      const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),8000);
      fetching=fetch('/journey-feed',{signal:ac.signal,cache:'no-store',credentials:'same-origin',redirect:'error'})
        .then(r=>{if(!r.ok)throw Error('index');return r.json()})
        .then(rows=>{
          if(!Array.isArray(rows)||!rows.length)throw Error('empty');
          const trips=new Map(),points=new Map(),areas=new Map();
          for(const r of rows){
            const thumb='/media/'+r.id+'/thumb';
            if(!imgPath.test(thumb))throw Error('id');
            const path='/trip/'+r.trip, country='/country/'+r.nation, region=country+'/'+r.region;
            const url=region+'?place='+encodeURIComponent(r.site);
            if(!trips.has(path))trips.set(path,{title:r.journey,cities:[]});
            const t=trips.get(path), key=path+region;
            if(!areas.has(key)){
              const c={zh:r.city||r.cityEn,en:r.cityEn,country:r.country,tripTitle:r.journey,places:[],frames:[]};
              areas.set(key,c);t.cities.push(c)
            }
            const c=areas.get(key);
            let p=c.places.find(p=>p.url===url);
            if(!p){p={zh:r.place||r.placeEn,en:r.placeEn,url,frames:[]};c.places.push(p)}
            const f={thumb,src:thumb.replace(/thumb$/,'large'),title:r.title||p.zh,info:r,place:p};
            p.frames.push(f);c.frames.push(f);
            const wide=r.width>=r.height*1.2 && r.width<r.height*2.25;
            if(!p.cover || (!p.wide && wide)){p.cover=f;p.wide=wide}
            for(const [href,name] of [[country,r.country],[region,c.zh],[url,p.zh]]){
              if(!points.has(href))points.set(href,{name,thumb,years:new Set(),ids:new Set()});
              const m=points.get(href);
              if(wide&&!m.wide){m.thumb=thumb;m.wide=true}
              m.ids.add(r.id);
              if(r.takenAt)m.years.add(r.takenAt.slice(0,4));
            }
          }
          // Keep the destination menu in route order, independent of the photo order.
          for(const c of areas.values()){
            const byTime=(a,b)=>(a.info.tripPosition||0)-(b.info.tripPosition||0);
            c.frames.sort(byTime);
            for(const p of c.places)p.frames.sort(byTime)
          }
          return cached={trips,points,rows}
        }).finally(()=>{clearTimeout(timer);fetching=null})
    }
    return fetching;
  }
  async function indexed(home,paths,path,signal){
    try{
      const {trips}=await directory();
      if(signal.aborted)throw Error('closed');
      if(!home && trips.has(path))return {...trips.get(path)};
      if(home && paths.every(p=>trips.has(p)))
        return {cities:paths.flatMap(p=>trips.get(p).cities),title:'全部行程',home:true};
    }catch{if(signal.aborted)throw Error('closed')}
    // Older, still-open server sessions can fall back to the original HTML paths.
    return home?readHome(paths,signal):readTrip(path,signal)
  }

  // Reuse the visible gallery order, including ties, unknown dates and interleaved cities.
  // Videos stay in the regular gallery and have no still-photo sequence number.
  function tripSequence(index,panel){
    const rank=new Map();
    for(const img of all(panel,'[aria-label="Album thumbnails"] button img')){
      const src=img.getAttribute('src');
      if(imgPath.test(src))rank.set(src,rank.size)
    }
    const byRank=(a,b)=>(rank.get(a.thumb)??Infinity)-(rank.get(b.thumb)??Infinity);
    const sequence=[], owners=new Map();
    for(const c of index.cities){
      c.frames.sort(byRank);
      for(const p of c.places)p.frames.sort(byRank);
      for(const f of c.frames){sequence.push(f);owners.set(f,c)}
    }
    index.sequence=sequence.sort(byRank);
    index.places=index.cities.flatMap(c=>c.places);
    index.owners=owners;
    index.positions=new Map(sequence.map((f,i)=>[f,i]))
  }
  function markerPreviews(){
    const card=el('aside'),image=new Image(),text=el('div'),title=el('strong'),meta=el('div');
    card.setAttribute('aria-hidden','true');
    card.style.cssText='position:fixed;z-index:48;display:flex;align-items:center;gap:12px;background:#141619f2;color:#fff;border:1px solid #ffffff30;padding:7px 16px 7px 7px;max-width:min(284px,94vw);border-radius:14px;box-shadow:0 8px 32px #0006;pointer-events:none;visibility:hidden';
    image.style.cssText='width:82px;height:62px;object-fit:cover;border-radius:9px';
    image.alt='';image.onerror=()=>{image.hidden=true};
    title.style.cssText='font:500 15px/1.4 system-ui;overflow-wrap:anywhere';
    meta.style.cssText='font:12px/1.5 system-ui;color:#e8c99e;margin-top:4px';
    text.append(title,meta);card.append(image,text);document.body.append(card);
    let anchor,timer;
    function hide(){clearTimeout(timer);anchor=null;card.style.visibility='hidden'}
    function reveal(e){
      const a=e.target.closest?.('button.mk[data-destination]');
      if(!a || a===anchor || e.pointerType==='touch' || a.dataset.active==='true' && a.dataset.kind==='location')return;
      hide();anchor=a;
      timer=setTimeout(async()=>{
        try{
          const m=(await directory()).points.get(a.dataset.destination);
          if(!m||a!==anchor||!a.isConnected||a.dataset.offscreen==='true'||sc.open)return;
          const years=[...m.years].sort();
          title.textContent=m.name;meta.textContent=(years.length?[years[0],...(years.length>1?[years.at(-1)]:[])].join('–')+' · ':'')+m.ids.size+' 张';
          image.hidden=false;image.src=m.thumb;
          const b=a.getBoundingClientRect(),w=card.offsetWidth,h=card.offsetHeight;
          card.style.left=Math.max(8,Math.min(innerWidth-w-8,b.left+(b.width-w)/2))+'px';
          card.style.top=(b.top>=h+20?b.top-h-10:b.bottom+10)+'px';
          card.style.visibility='visible'
        }catch{hide()}
      },e.type==='focusin'?50:185)
    }
    for(const type of ['pointerover','focusin'])document.addEventListener(type,reveal);
    for(const type of ['pointerout','focusout'])document.addEventListener(type,e=>{
      if(anchor?.contains(e.target)&&!anchor.contains(e.relatedTarget))hide();
    });
    for(const type of ['pointerdown','wheel','resize','popstate','keydown','blur'])window.addEventListener(type,hide,{passive:true,capture:true});
    new MutationObserver(()=>{if(anchor && !anchor.isConnected)hide()}).observe(document.body,{childList:true,subtree:true})
  }
  const host=el('journey-scene');
  host.lang='zh-CN';
  host.style.cssText='display:inline-flex;vertical-align:baseline';
  const shadow=host.attachShadow({mode:'open'});
  const $=s=>shadow.querySelector(s);
  const icons={
    plus:'M20 20l-5-5 M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M7 10h6 M10 7v6',
    minus:'M20 20l-5-5 M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M7 10h6',
    camera:'M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
    picture:'M3 4h18v16H3z M3 16l5-5 4 4 3-3 6 6 M17 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
    map:'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15 M15 6v15',
    x:'M6 6l12 12M6 18 18 6',prev:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',
    play:'M7 4l13 8-13 8z',pause:'M8 5v14M16 5v14',
    full:'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
    pin:'M12 22S4 14 4 10a8 8 0 1 1 16 0c0 4-8 12-8 12 M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
    films:'M4 3h16v18H4z M8 3v18M16 3v18M4 8h4M4 16h4M16 8h4M16 16h4M8 12h8',
    info:'M12 8h.01 M12 11v5 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
    down:'M5 9l7 7 7-7'
  };
  function icon(id) {return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7" aria-hidden="true"><path d="'+icons[id]+'"/></svg>';}
  function control(id,label,which=id,txt=''){
    return '<button class="'+id+'" type="button" aria-label="'+label+'" title="'+label+'">'+icon(which)+txt+'</button>';
  }
  shadow.innerHTML=`
    <style>:host{display:inline-flex;vertical-align:middle;pointer-events:auto;align-items:center;margin:20px 0 0 10px}
:host(.inline){margin:0;flex-shrink:0}
*{box-sizing:border-box}
[hidden]{display:none!important}
button,dialog,h1,h2,p{appearance:none;border:none;color:inherit;font:inherit;margin:0;padding:0;background:transparent}
button{display:inline-flex;gap:8px;justify-content:center;align-items:center;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:.22s ease;white-space:nowrap}
button:focus-visible{outline:2px solid #fff;outline-offset:-3px}
button:hover{background:#ffffff24}
svg{flex:none;width:18px;height:18px;display:block}
button.launch{height:44px;letter-spacing:.06em;padding:0 20px;border-radius:40px;color:#29231d;background:linear-gradient(#f6e8d3,#dfc6a6);font:500 14px -apple-system,BlinkMacSystemFont,'PingFang SC',sans-serif;box-shadow:0 3px 20px #0003}
.launch:hover{filter:brightness(1.1);transform:translateY(-1px)}
:host(.inline) .launch{font-size:13px;padding:0 13px;height:37px}
dialog{color-scheme:dark;position:fixed;margin:auto;inset:0;overflow:hidden;font:400 14px/1.4 -apple-system,BlinkMacSystemFont,'PingFang SC',sans-serif;color:#fff;user-select:none;-webkit-user-select:none}
.scene{--edge:clamp(22px,3.7vw,84px);--pad:clamp(13px,1.4vw,24px);--gap:clamp(10px,1vw,18px);width:100vw;max-width:100vw;height:100dvh;max-height:100dvh;background:#151618;isolation:isolate;overscroll-behavior:none}
.scene::backdrop{background:#151618}
.stage,.shade,.layer,.image,.soft{position:absolute;inset:0;width:100%;height:100%;overflow:hidden;pointer-events:none;object-fit:cover}
.stage{touch-action:pinch-zoom;pointer-events:auto;cursor:zoom-in}
.layer{opacity:0;transition:opacity .9s}
.current{opacity:1;animation:appear .85s both}
@keyframes appear{from{opacity:0} to{opacity:1}}
@keyframes drift{from{transform:scale(1)}to{transform:scale(1.055)}}
.image{animation:drift 9s ease-out both}
.still .image{animation-play-state:paused}
.soft{filter:blur(38px) brightness(.55);transform:scale(1.2)}
.fit .image{object-fit:contain;animation:none;margin:auto;height:76%;top:-15%;width:93%}
.shade{background:linear-gradient(90deg,rgba(9,13,18,.39),transparent 57%),linear-gradient(180deg,#080d183f,transparent 35%,transparent 57%,#060a126a)}
.glass{background:linear-gradient(118deg,#33373c4d,#11182036);border:1px solid #ffffff40;box-shadow:inset 0 1px #fff2,0 8px 34px #0002;-webkit-backdrop-filter:blur(24px) saturate(128%);backdrop-filter:blur(24px) saturate(128%)}
.top{position:absolute;top:calc(max(22px,3.4vh) + env(safe-area-inset-top));left:var(--edge);right:var(--edge);display:flex;align-items:center;justify-content:space-between;gap:24px}
.back,.tools,.cities{height:44px;border-radius:30px;display:flex;align-items:center;flex:none}
.back{padding:0 17px;font-size:13px}
nav,.rail{position:relative;overflow-x:auto;scrollbar-width:none;overscroll-behavior-x:contain;scroll-snap-type:x proximity}
nav::-webkit-scrollbar,.rail::-webkit-scrollbar{display:none}
.cities{display:flex;align-items:center;flex:0 1 auto;min-width:0;gap:2px;padding:4px;background-color:#090f1e24}
.cities>button{width:34px;height:34px;flex:none;border-radius:50%;background:#ffffff12}
.cities>button:hover:not(:disabled){background:#ffffff29}
.cities>button:disabled{opacity:.34;cursor:default;background:none}
.cities>button svg{width:16px}
nav{display:flex;align-items:center;flex:1 1 auto;min-width:0;height:100%;border-radius:30px;gap:2px}
.city{flex:none;font-size:13px;padding:0 clamp(12px,1.6vw,30px);height:100%;border-radius:30px;scroll-snap-align:center}
.city[aria-pressed=true]{background:#fff;color:#202124;font-weight:550;box-shadow:0 2px 8px #0002}
.tools{padding:0 4px}
.tools button,.bar button,.step button,.x{height:36px;width:36px;border-radius:50%}
.tools button{width:41px}
.hero{position:absolute;top:clamp(108px,19vh,280px);left:calc(var(--edge) + 5px);text-shadow:0 2px 22px #0006;max-width:80vw;pointer-events:none}
.eyebrow{display:flex;align-items:center;gap:7px;font-size:14px;letter-spacing:.1em}
.eyebrow svg{width:16px}
h1{font-size:clamp(46px,min(6.2vw,9.4vh),106px);font-weight:250;letter-spacing:.06em;line-height:1.22;margin:14px 0 0 -.05em}
h1.long{font-size:clamp(30px,4.5vw,60px)}
.english{font:italic 400 clamp(26px,3vw,52px)/1.08 Georgia,'Times New Roman',serif;letter-spacing:-.025em;opacity:.94}
.caption{font-size:clamp(15px,1.45vw,23px);font-weight:500;margin-top:clamp(16px,3.6vh,48px);letter-spacing:.06em;pointer-events:auto;text-shadow:0 1px 9px #0009;white-space:normal;text-align:left}
.caption:hover{background:none;text-decoration:underline;text-underline-offset:5px}
time{display:block;margin-top:6px;font-size:12px;letter-spacing:.08em;opacity:.9}
.dock{position:absolute;bottom:calc(max(20px,3.5vh) + env(safe-area-inset-bottom));left:var(--edge);right:var(--edge);border-radius:26px;padding:0 var(--pad) var(--pad);background-color:#1a1a1c22}
.bar,.row,.step{display:flex;align-items:center;gap:9px}
.bar{height:clamp(50px,7vh,66px);padding-left:3px}
.bar strong{font-size:14px;font-weight:520;letter-spacing:.07em}
.stats{font-size:12px;opacity:.84;margin-left:6px}
.count{margin-left:auto;padding-right:6px;opacity:.9;font-size:12px;letter-spacing:.12em;font-variant-numeric:tabular-nums}
.bar button,.step button{border:1px solid #fff4;width:32px;height:32px}
.bar button.next{background:#fffffff0;color:#151515}
.bar button.next:hover{background:#fff;transform:translateX(2px)}
.rail{display:flex;gap:var(--gap);border-radius:15px;scroll-padding-inline:1px}
.place{height:clamp(106px,min(16.5vh,13vw),244px);min-width:0;flex:1 0 calc((100% - 3 * var(--gap))/4);position:relative;border-radius:15px;overflow:hidden;background:#1119;isolation:isolate;scroll-snap-align:start}
.place img,.place:before,.place:after{position:absolute;inset:0;display:block;width:100%;height:100%;object-fit:cover}
.place img{z-index:-2;transition:transform .5s}
.place:hover img{transform:scale(1.06)}
.place:before{content:'';background:linear-gradient(transparent 24%,#0002 41%,#040811c9);z-index:-1}
.place:after{content:'';border-radius:inherit;border:1px solid #fff2}
.place[aria-pressed=true]:after{border:2px solid #fff}
.placeName,small{position:absolute;left:15px;right:15px;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-shadow:0 1px 8px #1118}
.placeName{bottom:29px;font-weight:540;font-size:15px}
small{font-size:11px;opacity:.82;bottom:13px}
b{position:absolute;right:11px;top:9px;padding:3px 7px;background:#10101755;border-radius:12px;font-size:10px;font-weight:450;letter-spacing:.08em}
.line{position:absolute;bottom:0;left:0;right:0;height:2px;pointer-events:none}
.line div{transform-origin:left;transform:scaleX(0);height:100%;background:#ffffffa0}
.status{position:absolute;top:49%;left:50%;transform:translate(-50%,-50%);padding:14px 20px;display:flex;align-items:center;gap:12px;border-radius:40px;background:#12161cbb;white-space:nowrap}
.status button{color:#ffe5bd}
.status.waiting{top:50%;background:transparent;border-radius:0;padding:0;pointer-events:none}
.status.waiting span{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}
.landmark{display:block;width:min(52vw,58dvh,clamp(156px,19vw,240px));height:auto;aspect-ratio:288/208}
.scene:has(.status.waiting) :is(.shade,.line){visibility:hidden}
.scene:has(.status.waiting) .stage{pointer-events:none;cursor:default}
.scene:has(.status:not([hidden])):not(:has(.layer)) :is(.hero,.dock,.grip,.cities,.tools){visibility:hidden}
.clean :is(.dock,.hero,.shade,.cities,.back,.line,.pause,.soft){display:none}
.clean .top{justify-content:flex-end}
.clean .stage{background:#090909;cursor:zoom-out}
.clean .image{width:100%;height:100%;top:0;object-fit:contain;animation:none}
.clean .tools{opacity:.5;padding:0}
.clean .tools:hover{opacity:1}
.scene:not(.clean) .magnify{display:none}
.clean.magnified .stage{cursor:grab;touch-action:none}
.clean.magnified .stage:active{cursor:grabbing}
.clean.magnified .layer.current{transform:scale(2);transform-origin:var(--origin,50% 50%)}
.magnify[aria-pressed=true]{background:#ffffff24}

.detail{width:min(800px,76vw,102vh);max-height:92dvh;max-width:95vw;border-radius:24px;background:#19191c;box-shadow:0 30px 94px #0007,0 0 0 1px #fff2;animation:rise .28s both}
.detail::backdrop{background:#10101891;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}
@keyframes rise{from{opacity:0;transform:translateY(10px) scale(.97)}to{opacity:1;transform:none}}
.photo{background:#111;display:flex;align-items:center;justify-content:center;cursor:zoom-in;touch-action:pinch-zoom}
.photo img{display:block;object-fit:contain;width:100%;height:auto;max-height:calc(90dvh - 152px);pointer-events:none}
.x{position:absolute;right:14px;top:14px;background:#15161ac2;border:1px solid #fff4}
.x:hover{background:#0a0a0b}
.meta{padding:19px 24px 22px}
.row{justify-content:space-between}
h2{font-size:22px;font-weight:520;letter-spacing:.04em}
.meta p{font-size:13px;color:#bfbfca;margin-top:3px}
.step{font-size:12px;white-space:nowrap;flex:none;font-variant-numeric:tabular-nums}
.tags{display:flex;flex-wrap:wrap;gap:6px;margin-top:14px}
.tags span{font-size:12px;padding:5px 9px;color:#eeedf3;background:#ffffff0e;border-radius:8px}
@media(max-width:880px){
 .scene{--edge:20px}
 .top{gap:14px}
 .city{padding:0 15px}
 .place{flex-basis:calc((100% - 2 * var(--gap))/3)}
 .detail{width:90vw}
}
@media(max-width:650px){
 .scene{--edge:16px;--pad:11px}
 .launch{padding:0 14px!important;font-size:13px!important}
 :host(.inline) .launch{font-size:0!important;padding:0!important;gap:0;width:37px}
 .top{top:calc(14px + env(safe-area-inset-top))}
 .cities{position:absolute;left:0;right:0;top:55px;height:40px}
 .hero{top:calc(19vh + env(safe-area-inset-top));max-width:90vw}
 .eyebrow{font-size:12px}
 .dock{border-radius:20px;bottom:calc(15px + env(safe-area-inset-bottom))}
 .bar{gap:6px;height:49px}.bar strong{font-size:13px}
 .stats{display:none}
 .place{flex-basis:46%;height:clamp(92px,13.8dvh,138px);border-radius:12px}
 .placeName,small{left:11px;right:9px}.placeName{font-size:13px;bottom:23px}small{font-size:10px;bottom:10px}
 .meta{padding:14px 16px 16px}.meta p{font-size:11px}.tags{margin-top:10px;gap:5px}.tags span{font-size:11px;padding:4px 6px}
 h2{font-size:18px}.step{gap:6px;font-size:10px}.detail{border-radius:18px;width:93vw}
 .photo img{max-height:calc(90dvh - 186px)}
}
@media(max-height:580px){
 .scene{--edge:16px;--pad:9px}.top{top:calc(10px + env(safe-area-inset-top));gap:10px}
 .hero{top:calc(16dvh + env(safe-area-inset-top))}.eyebrow,time{font-size:11px}
 h1,h1.long{font-size:34px;margin-top:5px}.english{font-size:21px}.caption{font-size:14px;margin-top:9px}
 .dock{bottom:calc(9px + env(safe-area-inset-bottom));border-radius:17px}
 .place{height:clamp(65px,17dvh,95px);border-radius:10px}
 .placeName{font-size:13px;bottom:9px;left:9px}.place small{display:none}
 .bar{height:42px}.bar button{width:29px;height:29px}
 .tags{display:none}.meta{padding:10px 16px}.photo img{max-height:calc(90dvh - 85px)}h2{font-size:16px}
 .detail{width:min(80vw,117vh)}
}
@media(max-width:650px) and (max-height:660px){
 .hero{top:calc(123px + env(safe-area-inset-top))}.english,.eyebrow,time{display:none}
 h1,h1.long{font-size:30px}.caption{font-size:13px}
}
@media(prefers-reduced-motion:reduce){
 *,*:before,*:after{animation:none!important;transition:none!important}
}
.land .soft{display:none}
.scene:not(.clean) .wide .image{height:47%;top:-11%;width:100%;object-fit:cover;object-position:left center;animation:pass 11.4s ease-in-out both}
.scene.still:not(.clean) .wide .image{animation-play-state:paused}
@keyframes pass{from{object-position:left center}to{object-position:right center}}
@media(max-aspect-ratio:4/5) and (min-height:440px) {
 .scene:not(.clean) .land .soft{display:block}
 .scene:not(.clean) .land .image{object-fit:contain;margin:auto;inset:0;top:5%;width:100%;height:48%;animation:none}
 .scene:not(.clean) .wide .image{height:33%;top:5%}
 .hero{top:calc(123px + env(safe-area-inset-top))}
 h1,h1.long{font-size:clamp(29px,4.6vh,50px);margin:6px 0 0}
 .english{font-size:22px}
 .caption{margin-top:12px}
 .scene:has(.land.current,.wide.current) .shade{background:linear-gradient(#04080f29,transparent 37%,transparent 69%,#090c173d)}
 .scene:has(.land.current,.wide.current) .hero{top:calc(116px + env(safe-area-inset-top))}
 .scene:has(.land.current,.wide.current) .english{display:inline-block;margin-left:11px;font-size:19px}
 .scene:has(.land.current,.wide.current) h1{display:inline-block}
 .scene:has(.land.current,.wide.current) .caption{display:flex;max-width:88vw;margin-top:10px}
}
@media (max-width:365px){button.launch{padding:0 11px!important}}
@media(prefers-reduced-motion:reduce){.scene:not(.clean) .wide .image{animation:none;object-fit:contain}}

.photo img{min-height:min(25vh,210px)}
.scene.still:not(.clean) .wide .image{object-fit:contain;animation:none}
@media (min-height:740px) and (max-aspect-ratio:4/5){
 .scene:has(.land.current,.wide.current) .hero{top:calc(143px + env(safe-area-inset-top))}
}
@media (min-width:890px){
 .scene:not(.clean) .fit:not(.wide) .image{width:68%;left:22%;top:-15%;height:66%}
}

.scene.local .cities,.scene.single :is(.pause,.dock,.line){display:none}
.grip{display:none}
/* The activation area is measured before transforms. Only the strip moves. */
.scene{
  --pad:clamp(9px,1vw,14px);--gap:clamp(7px,.65vw,12px);
  --tile:clamp(70px,9.25dvh,116px);
  --lift:calc(26px + env(safe-area-inset-bottom));
}
.scene .dock{
  bottom:var(--lift);margin-inline:auto;width:max-content;max-width:calc(100% - 2 * var(--edge));
  border-radius:19px;transition:transform .32s cubic-bezier(.2,.78,.22,1),opacity .22s ease;
}
.scene .dock[inert]{
  transform:translate3d(0,calc(100% + var(--lift) + 6px),0);opacity:0;pointer-events:none;
  transition:transform .3s cubic-bezier(.4,0,.7,.25),opacity .22s ease-in;
}
.scene .bar{height:clamp(42px,4.6dvh,49px);gap:7px}
.scene .bar strong{font-size:13px}
.scene .rail{justify-content:flex-start;border-radius:11px}
.scene .place{
  flex:none;width:clamp(128px,calc(1.92 * var(--tile)),224px);height:var(--tile);border-radius:11px;
}
.scene .place b{top:6px;right:7px;background:#12121296}
.scene:not(.single):not(.clean) .grip{
  display:flex;position:absolute;bottom:env(safe-area-inset-bottom);left:50%;transform:translateX(-50%);
  border-radius:18px;background:transparent;width:108px;height:44px;touch-action:manipulation;
}
.grip:before{
  content:'';width:44px;height:4px;border-radius:3px;background:#ffffffb8;
  box-shadow:0 1px 5px #0005,0 0 0 1px #1112;transition:opacity .2s,transform .24s;
}
.grip[aria-expanded=true]:before{opacity:.5;transform:scaleX(.74)}
@media(hover:hover) and (pointer:fine){
  .grip[aria-expanded=true]:not(:focus-visible){opacity:0;pointer-events:none}
}
@media(pointer:coarse){
  .scene{--lift:calc(44px + env(safe-area-inset-bottom))}
  .scene .bar{height:48px}
  .scene .bar button{width:38px;height:38px}
}
@media(max-width:650px){
  .scene{--tile:clamp(63px,8.8dvh,88px)}
  .scene .bar{gap:5px}
  .scene .count{padding-right:2px;letter-spacing:.06em}
}
@media(max-height:580px){
  .scene{--tile:clamp(50px,12dvh,68px)}
  .scene .place{width:clamp(100px,25dvh,136px)}
}
.scene:not(.local) .dock{min-width:min(336px,calc(100% - 2 * var(--edge)))}
.scene:not(.local) .place{flex:1 0 auto;width:clamp(176px,calc(2.28 * var(--tile)),268px)}
.scene:not(.local) .place:before{background:linear-gradient(transparent 5%,#0002 28%,#030609cb)}
.scene:not(.local) .placeName,.scene:not(.local) small{left:11px;right:10px}
.scene:not(.local) .placeName{bottom:22px;font-size:14px}
.scene:not(.local) small{bottom:8px;font-size:10px}
@media(max-width:650px){
  .scene:not(.local) .place{width:clamp(142px,44vw,190px)}
  .scene:not(.local) .placeName{bottom:19px;font-size:13px}
  .scene:not(.local) small{bottom:5px}
}
@media(max-height:580px){
  .scene:not(.local) .placeName{bottom:6px;font-size:13px}
}
.scene.local .caption span:empty{display:none}
.scene.single .tools{padding:0}
.scene.local .hero h1.long{font-size:clamp(26px,3.9vw,54px);line-height:1.25}
@media(max-width:650px){
  .scene.local .hero,.scene.local:has(.land.current,.wide.current) .hero{top:calc(82px + env(safe-area-inset-top))}
  .scene.local .hero h1.long{font-size:23px}
}
@media(max-height:490px){
  .scene.local .hero h1.long{font-size:21px}
}
/* Keep a single navigation affordance regardless of the number of cities. */
.scene .destination{font-weight:450;height:44px;padding:0 17px;min-width:0;max-width:45vw;border-radius:24px;gap:10px;letter-spacing:.04em}
.destination span{overflow:hidden;text-overflow:ellipsis}
.destination:disabled{cursor:default}
.destination:disabled svg{display:none}
.destination svg{width:15px;color:#eed8b6}
.picker{max-width:calc(100vw - 28px);width:552px;max-height:min(76dvh,630px);border:1px solid #ffffff29;background:#151719f5;border-radius:22px;overflow:auto;overscroll-behavior:contain;box-shadow:0 24px 68px #0005}
.picker::backdrop{background:#06090d82;backdrop-filter:blur(12px)}
.picker header{position:sticky;z-index:2;top:0;display:flex;align-items:center;justify-content:space-between;background:#16181a;padding:12px 14px 10px 24px;font-size:17px;border-bottom:1px solid #ffffff14}
.picker-close{width:42px;height:42px;border-radius:50%}
.picker nav{display:block;height:auto;overflow:visible;padding:4px 20px 22px;white-space:normal}
.picker section{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px}
.picker h2{grid-column:1/-1;margin:16px 8px 5px;font:500 13px/1.5 system-ui;color:#e1c598;letter-spacing:.12em}
.picker .city{height:auto;min-height:56px;display:flex;flex-direction:column;align-items:flex-start;gap:2px;border-radius:11px;padding:8px 12px;white-space:normal;text-align:left;font-size:15px}
.picker em{font:italic 14px Georgia,serif;opacity:.68;overflow-wrap:anywhere}
.picker .city[aria-pressed=true]{color:#f4ddba;background:#cfab6d24;box-shadow:inset 0 0 0 1px #deb27466}
.scene .tools button{height:42px;width:41px}
.scene .bar .modes{display:flex;background:#07080946;padding:2px;border-radius:20px}
.scene .modes button{height:29px;width:51px;color:white;border:0;border-radius:17px;font-size:13px}
.scene .modes [aria-pressed=true]{background:#f3eee5;color:#171716;font-weight:550}
.scene.photos .place{flex:0 0 auto;width:clamp(96px,calc(1.53 * var(--tile)),190px)}
.scene.photos .place:before{background:linear-gradient(200deg,#1115,transparent 33%)}
.scene.photos .dock{min-width:min(305px,calc(100% - 2 * var(--edge)))}
.scene .stage{touch-action:none;cursor:pointer}
.scene .hero{transition:opacity .55s;max-width:min(70vw,930px)}
.scene.subtle .hero:not(:focus-within){opacity:0;visibility:hidden;transition:opacity .55s,visibility 0s .55s}
.scene .shade{transition:opacity .6s;background:linear-gradient(90deg,rgba(6,10,14,var(--veil,.43)),transparent 62%),linear-gradient(#06090c38,transparent 29%,transparent 70%,#02030442)}
.scene.subtle .shade{opacity:.18}
.scene .soft{filter:blur(48px) saturate(.64) brightness(.4)}
.scene.bright .glass{background:#0d101874;border-color:#ffffff54}
.scene.bright .hero{text-shadow:0 1px 8px #000b,0 3px 22px #0006}
.scene .hero h1{font-weight:300;letter-spacing:.045em}
.scene.clean .tools{opacity:1}
.scene .tools .magnify,.scene.clean:not(.single) .pause,.scene.clean .back{display:inline-flex}
.scene.clean .top{justify-content:space-between}
.scene.clean.magnified .layer.current{transform:var(--zoom);transform-origin:50% 50%}
.scene.clean .image{margin:0;inset:0;width:100%;height:100%;object-fit:contain}
.scene.quiet :is(.top,.hero,.line,.grip,.dock,.shade){display:none!important}
.scene.quiet .stage{cursor:default}
.scene .tools :is(.full,.magnify)[aria-pressed=true]{background:#fff2}
@media(max-width:760px){
 .scene .top{gap:6px;left:12px;right:12px}
 .scene .back{width:44px;height:44px;padding:0}
 .scene .back span{display:none}
 .scene .tools button{width:39px}
 .scene .destination{padding:0 11px;flex:auto;gap:4px;font-size:13px}
 .scene .tools{padding:0 2px}
 .scene .hero{max-width:88vw}
 .scene .hero h1.long{font-size:clamp(22px,6vw,38px)}
 .scene .hero .english{font-size:clamp(18px,5vw,28px)}
 .scene .bar{gap:4px}
 .scene .count{font-size:11px;letter-spacing:0}
 .scene .bar strong{font-size:12px}
}
@media(max-width:420px){
 .scene .tools button{width:36px}
 .scene .destination svg{width:12px}
 .scene .bar .modes button{width:45px}
 .picker nav{padding:4px 12px 20px}
 .picker .city{padding:8px;font-size:14px}
 .picker em{font-size:12px}
}
@media(max-width:359px){.scene .tools button{width:33px}.scene .bar>button{width:32px;height:36px}.scene .bar strong{letter-spacing:0}}
@media(prefers-reduced-motion:reduce){.scene *{transition:none!important;animation:none!important}}
@media(max-width:380px){.destination .nation{display:none}}
.scene.cover:not(.clean) .layer .image{position:absolute;inset:0;margin:0;width:100%;height:100%;object-fit:cover;object-position:center;animation:none}
.scene.cover .soft{display:none}
.scene .tools .full[data-fill=true]{color:#ffdaa4}
@media(pointer:coarse){.scene .modes button{height:36px}}
@media(max-height:530px){.scene .hero .english{font-size:21px}.scene .hero .caption{margin-top:10px}}
:host(.library-only) .launch{display:none}
.curate{display:flex;gap:8px;margin-top:12px;flex-wrap:wrap}
.curate:empty{display:none}
.curate button{border:1px solid #ffffff38;border-radius:24px;height:40px;padding:0 13px;font-size:13px;gap:6px}
.curate [aria-pressed=true]{color:#f4d29e;background:#eebc6e12;border-color:#f4d29e65}
.curate .star[aria-pressed=true] svg{fill:currentColor}
.detail{overflow:auto;overscroll-behavior:contain}
.photo img{max-height:calc(90dvh - 215px)}
@media(max-height:520px){.photo img{max-height:52dvh}.curate{margin-top:4px}}
.scene .count{white-space:nowrap}
.row h2{min-width:0;overflow-wrap:anywhere}
@media(max-width:480px){
  .scene .bar>svg{display:none}
  .scene .count{letter-spacing:0;padding:0;font-size:12px}
  .detail .row{flex-wrap:wrap;gap:4px 8px}
  .detail .step{margin-left:auto;font-size:12px}
  .detail .step button{height:38px;width:38px}
  .detail .curate{flex-wrap:wrap;gap:6px}
  .detail .curate button{padding-inline:10px}
}
@media(max-width:359px){
  .scene .bar .modes button{width:40px}
  .scene .count{font-size:11px}
  .detail .meta{padding:12px}
}
@media(max-aspect-ratio:4/5) and (max-height:690px){
  .scene:has(.land.current,.wide.current) .hero{top:calc(72px + env(safe-area-inset-top))}
  .scene:has(.land.current,.wide.current) .english{display:none}
  .scene:not(.clean):not(.cover) .land .image{top:0;height:41%}
  .scene:has(.land.current,.wide.current) .caption{margin-top:4px}
  .scene:has(.land.current,.wide.current) time{display:none}
}
@media(max-height:520px) and (orientation:landscape){
  .scene .top{left:max(16px,env(safe-area-inset-left));right:max(16px,env(safe-area-inset-right))}
  .scene .dock{max-width:calc(100% - 2 * max(16px,env(safe-area-inset-left),env(safe-area-inset-right)))}
}
</style>
    <button type="button" class="launch" aria-haspopup="dialog">${icon('films')}沉浸影集</button>
    <dialog class="scene" aria-label="沉浸影集">
      <div class="stage"><div class="shade"></div></div>
      <header class="top">
        <button class="back glass" aria-label="返回">${icon('map')}<span>返回地图</span></button>
        <button class="destination glass" aria-haspopup="dialog" aria-label="按国家选择地区"><span>选择地区</span>${icon('down')}</button>
        <div class="tools glass">
          ${control('pause','暂停播放')}${control('info','照片详情')}${control('magnify','放大查看原图','plus')}${control('full','完整构图')}
        </div>
      </header>
      <section class="hero">
        <div class="eyebrow">${icon('pin')}<span class="trip"></span></div>
        <h1></h1><div class="english"></div>
        <button class="caption"><span></span>${icon('next')}</button>
        <time></time>
      </section>
      <button type="button" class="grip" aria-label="收起地点照片" aria-controls="place-strip" aria-expanded="true"></button>
      <aside id="place-strip" class="dock glass">
        <div class="bar">
          ${icon('picture')}<strong>沿途风景</strong>
          <div class="modes" role="group" aria-label="缩略栏内容">
            <button class="mode-photo">照片</button><button class="mode-site">地点</button>
          </div><span class="stats"></span>
          <div class="count"></div>
          ${control('prev','上一张')}${control('next','下一张')}
        </div>
        <div class="rail" role="group" aria-label="地点相册"></div>
      </aside>
      <div class="status" role="status" aria-atomic="true" hidden>
        <canvas class="landmark" width="288" height="208" aria-hidden="true" hidden></canvas>
        <span></span><button hidden>重试</button>
      </div>
      <div class="line"><div></div></div>
      <dialog class="picker" aria-label="选择地区">
        <div><header>选择地区${control('picker-close','关闭','x')}</header><nav aria-label="按国家选择地区"></nav></div>
      </dialog>
      <dialog class="detail" aria-label="照片详情">
        <div class="photo"><img alt=""></div>
        ${control('x','关闭详情')}
        <div class="meta">
          <div class="row"><div><h2></h2><p></p></div>
            <div class="step">${control('dprev','地点上一张','prev')}<span></span>${control('dnext','地点下一张','next')}</div>
          </div>
          <div class="tags"></div><div class="curate"></div>
        </div>
      </dialog>
    </dialog>`;
  const sc=$('.scene'),popup=$('.detail'),rail=$('.rail'),nav=$('nav'),stage=$('.stage');
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const num=n=>String(n).padStart(2,'0');
  const label=(s,text)=>$(s).textContent=text||'';
  const dateOf=f=>{
    const d=f.info.takenAt;
    if(!d) return '';
    const t=new Date(d);
    return Number.isNaN(+t)?d:t.getFullYear()+' 年 '+(t.getMonth()+1)+' 月 '+t.getDate()+' 日';
  };
  let album,city,frame,at=0,timeout,request,seq=0,paused=reduce.matches;

  // Keep private data transient. The original is never in the prefetch queue.
  const limited=()=>navigator.connection?.saveData || /(^|-)2g$/.test(navigator.connection?.effectiveType||'');
  const largePath=/^\/media\/media-[0-9a-f]{64}\/large$/;
  const neighbours=new Map();
  let queued, focus, plane, loading, upgradeTimer, settling, pendingPreview;
  let detailZoom=false;
  function trim(except=[]){
    clearTimeout(queued);
    for(const [src,pic] of neighbours) if(!except.includes(src)){
      neighbours.delete(src);pic.removeAttribute('src');
    }
  }
  function around(list,index){
    if(list.length<2 || index<0)return [];
    return [...new Set([list[(index+1)%list.length],list[(index+list.length-1)%list.length]])]
      .filter(s=>largePath.test(s) && s!==list[index]);
  }
  function prepare(list){
    trim(list);
    if(!list.length || document.hidden || limited())return;
    queued=setTimeout(()=>{
      if(document.hidden || limited() || loading)return;
      for(const src of list){
        if(neighbours.has(src))continue;
        const pic=new Image();
        pic.decoding='async';pic.fetchPriority='low';
        neighbours.set(src,pic);pic.src=src;
        pic.decode().catch(()=>{if(neighbours.get(src)===pic)neighbours.delete(src);});
      }
    },450);
  }
  function clearFocus(){
    clearTimeout(upgradeTimer);
    if(loading)loading.removeAttribute('src');
    loading=null;
    if(plane){plane.remove();plane=null;}
    if(focus)delete focus.pic.dataset.resolution;
    focus=null;
  }
  function wanted(){
    const immersive=sc.open;
    const button=immersive?null:document.querySelector('[data-gallery-stage] button[aria-pressed]');
    const pic=immersive?stage.querySelector('.current .image:not([data-enhanced])'):
      button?.querySelector('img:not([data-enhanced])');
    const src=pic?.getAttribute('src');
    if(!pic || !largePath.test(src) || document.hidden || (immersive && (!frame || src!==frame.src || popup.open)))return;
    const zoomed=(immersive?detailZoom:button.getAttribute('aria-pressed')==='true') || (window.visualViewport?.scale||1)>1.05;
    let kind=zoomed?'original':'large';
    if(immersive && !zoomed && !limited() && pic.naturalWidth>0){
      const fit=getComputedStyle(pic).objectFit==='contain'?Math.min:Math.max;
      const ratio=fit(pic.clientWidth/pic.naturalWidth,pic.clientHeight/pic.naturalHeight);
      const dpr=window.devicePixelRatio||1;
      const base=Math.max(pic.naturalWidth,pic.naturalHeight);
      const source=Math.max(frame.info.width||0,frame.info.height||0);
      if(base===2560 && (!source || source>base) && ratio*dpr>1.01) kind='uhd';
    }
    return {pic,src,kind,immersive};
  }
  function matches(a,b){return !!a && !!b && a.pic===b.pic && a.src===b.src && a.kind===b.kind;}
  function adjacent(now){
    if(!now || now.kind==='original' || limited())return [];
    if(now.immersive){
      const allFrames=album.sequence||album.cities.flatMap(c=>c.frames);
      return around(allFrames.map(f=>f.src),allFrames.indexOf(frame));
    }
    const list=all(document,'[aria-label="Album thumbnails"] button img')
      .map(x=>(x.getAttribute('src')||'').replace(/\/thumb$/,'/large'));
    return around(list,list.indexOf(now.src));
  }
  function syncResolution(){
    const next=wanted();
    if(matches(focus,next))return;
    // Keep a decoded UHD frame visible until the full JPEG has decoded.
    const keep=next && plane && next.pic===focus?.pic && next.src===focus.src &&
      next.kind==='original' && plane.dataset.enhanced==='uhd'?plane:null;
    if(keep)plane=null;
    clearFocus();
    if(!next){trim();return;}
    const {pic,src,kind,immersive}=next;
    focus=next;plane=keep;
    pic.dataset.resolution=keep?'uhd':'large';
    const near=adjacent(next);
    trim(near);
    if(kind==='large'){prepare(near);return;}
    upgradeTimer=setTimeout(async()=>{
      if(focus!==next || !matches(next,wanted()))return;
      const hd=loading=new Image();
      hd.alt='';hd.decoding='async';hd.fetchPriority=kind==='original'?'high':'auto';
      hd.dataset.enhanced=kind;
      hd.src=src.replace(/large$/,kind);
      try{
        await hd.decode();
        if(loading!==hd || focus!==next || !pic.isConnected || !matches(next,wanted()))return;
        if(immersive)hd.className='image';
        else hd.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:contain;pointer-events:none';
        hd.setAttribute('aria-hidden','true');
        pic.parentNode.appendChild(hd);
        if(immersive){
          const from=pic.getAnimations()[0],to=hd.getAnimations()[0];
          if(from && to && from.currentTime!=null)to.currentTime=from.currentTime;
        }
        plane?.remove();plane=hd;pic.dataset.resolution=kind;
      }catch{
        // Keep the already visible preview during failures or a cancelled switch.
        if(loading===hd && focus===next)pic.dataset.resolution=plane?.dataset.enhanced||'preview';
      }finally{
        if(loading===hd){loading=null;prepare(near);}
      }
    },kind==='original'?65:190);
  }
  function resized(){
    clearTimeout(settling);settling=setTimeout(syncResolution,110);
  }
  window.addEventListener('resize',resized);
  window.visualViewport?.addEventListener('resize',resized);
  window.addEventListener('online',()=>{if(focus?.pic.dataset.resolution==='preview')clearFocus();syncResolution();});
  document.addEventListener('visibilitychange',syncResolution);
  const zoomKey=$('.magnify');
  let scale=1,tx=0,ty=0,returnFit=false,previousTap=null,tapTimer;
  const fingers=new Map();
  function fit(on){
    sc.classList.toggle('clean',on);
    const fill=sc.classList.contains('cover')&&!on;
    const label=on?'铺满屏幕':fill?'自动构图':'完整构图';
    $('.full').dataset.fill=String(fill);
    $('.full').title=label;$('.full').setAttribute('aria-label',label);
    $('.full').setAttribute('aria-pressed',String(on));
    $('.full').innerHTML=icon(on?'x':'full');
  }
  function moveZoom(x,y){
    const w=stage.clientWidth,h=stage.clientHeight;
    const p=stage.querySelector('.current img.image');
    const r=p?.naturalWidth && p.naturalWidth/p.naturalHeight || w/h;
    const limitX=Math.max(0,(Math.min(w,h*r)*scale-w)/2);
    const limitY=Math.max(0,(Math.min(h,w/r)*scale-h)/2);
    tx=Math.max(-limitX,Math.min(limitX,x));ty=Math.max(-limitY,Math.min(limitY,y));
    stage.style.setProperty('--zoom','translate3d('+tx+'px,'+ty+'px,0) scale('+scale+')')
  }
  function zoomTo(value,x=stage.clientWidth/2,y=stage.clientHeight/2){
    if(!frame || !stage.querySelector('.current'))return;
    const before=scale;
    scale=Math.max(1,Math.min(5,value));
    const on=scale>1.01;
    if(!on)scale=1;
    if(on!==detailZoom){
      if(on){returnFit=sc.classList.contains('clean');fit(true);paused=true;cancel()}
      else fit(returnFit);
      detailZoom=on;sc.classList.toggle('magnified',on);
      zoomKey.setAttribute('aria-pressed',String(on));
      zoomKey.title=on?'还原':'放大查看原图';
      zoomKey.setAttribute('aria-label',zoomKey.title);
      zoomKey.innerHTML=icon(on?'minus':'plus');
      playback();syncResolution()
    }
    const k=scale/before;
    moveZoom(on?tx*k+(x-stage.clientWidth/2)*(1-k):0,on?ty*k+(y-stage.clientHeight/2)*(1-k):0)
  }
  function magnify(on){zoomTo(on?2:1)}
  zoomKey.onclick=()=>magnify(!detailZoom);
  window.addEventListener('resize',()=>{if(detailZoom)moveZoom(tx,ty)});
  function quiet(on){
    sc.classList.toggle('quiet',on);
    if(!on){showTitle();setStrip(true);hideSoon(2700)}
  }
  function tap(x,y){
    const now=performance.now();
    if(previousTap && now-previousTap.t<295 && Math.hypot(x-previousTap.x,y-previousTap.y)<36){
      clearTimeout(tapTimer);previousTap=null;
      zoomTo(detailZoom?1:2.25,x,y);return
    }
    previousTap={x,y,t:now};
    clearTimeout(tapTimer);
    tapTimer=setTimeout(()=>{previousTap=null;if(sc.open)quiet(!sc.classList.contains('quiet'))},295)
  }
  const pair=()=>{
    const [a,b]=[...fingers.values()];
    return {d:Math.max(1,Math.hypot(b.x-a.x,b.y-a.y)),x:(a.x+b.x)/2,y:(a.y+b.y)/2}
  };
  let multi=false,startPoint;
  stage.addEventListener('pointerdown',e=>{
    if(e.button!==0 || fingers.size>=2 || !frame)return;
    if(!fingers.size){multi=false;startPoint={x:e.clientX,y:e.clientY}}
    stage.setPointerCapture(e.pointerId);fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(fingers.size===2){multi=true;clearTimeout(tapTimer);previousTap=null}
  });
  stage.addEventListener('pointermove',e=>{
    const f=fingers.get(e.pointerId);if(!f)return;
    const old=fingers.size===2?pair():null;
    const dx=e.clientX-f.x,dy=e.clientY-f.y;
    f.x=e.clientX;f.y=e.clientY;
    if(old){
      const n=pair();zoomTo(scale*n.d/old.d,old.x,old.y);
      moveZoom(tx+n.x-old.x,ty+n.y-old.y)
    }else if(detailZoom)moveZoom(tx+dx,ty+dy)
  });
  stage.addEventListener('pointerup',e=>{
    if(!fingers.delete(e.pointerId)||multi)return;
    const dx=e.clientX-startPoint.x,dy=e.clientY-startPoint.y;
    if(!detailZoom && Math.abs(dx)>36 && Math.abs(dx)>Math.abs(dy)*1.3)step(dx>0?-1:1);
    else if(Math.hypot(dx,dy)<9)tap(e.clientX,e.clientY)
  });
  for(const type of ['pointercancel','lostpointercapture'])stage.addEventListener(type,e=>{
    if(fingers.delete(e.pointerId))multi=true
  });
  // The regular map and trip lightboxes use the same media selector.
  let observed=false;
  function observePanel(){
    if(observed)return;
    observed=true;queueMicrotask(()=>{observed=false;if(!sc.open)syncResolution();});
  }
  new MutationObserver(observePanel).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-pressed','src']});
  observePanel();

  const picker=$('.picker'),countryKey=$('.destination');
  function grouped(){
    nav.replaceChildren();
    const groups=new Map();
    for(const c of album.cities){
      const name=c.country||'行程';
      if(!groups.has(name)){
        const section=el('section');section.append(el('h2','',name));nav.append(section);groups.set(name,section)
      }
      const k=c.control=el('button','city');
      k.type='button';k.title=[c.en,c.tripTitle].filter(Boolean).join(' · ');
      k.append(el('span','',c.zh),el('em','',c.en||''));
      k.onclick=()=>{picker.close();display(c,c.frames.indexOf(c.places[0].cover));setStrip(true);hideSoon(2400)};
      groups.get(name).append(k)
    }
  }
  countryKey.onclick=()=>{
    if(!album)return;
    cancel();picker.showModal();
    const selected=nav.querySelector('[aria-pressed=true]');
    selected?.scrollIntoView({block:'center'});selected?.focus({preventScroll:true})
  };
  picker.onclick=e=>{if(e.target===picker)picker.close()};
  $('.picker-close').onclick=()=>picker.close();
  picker.onclose=()=>schedule();
  let stripMode='photos',fadeTimer;
  function showTitle(){
    clearTimeout(fadeTimer);sc.classList.remove('subtle');
    if(!reduce.matches)fadeTimer=setTimeout(()=>sc.classList.add('subtle'),3000)
  }
  function tone(pic){
    // Sample the region behind the title once, only in memory.
    try{
      const t=el('canvas');t.width=12;t.height=8;
      const g=t.getContext('2d');g.drawImage(pic,0,0,12,8);
      const v=g.getImageData(0,1,5,4).data;
      let L=0;for(let i=0;i<v.length;i+=4)L+=(v[i]*.2126+v[i+1]*.7152+v[i+2]*.0722)/20;
      sc.style.setProperty('--veil',String(Math.max(.18,Math.min(.73,(L-44)/245))));
      sc.classList.toggle('bright',L>137);
    }catch{sc.style.setProperty('--veil','.47')}
  }
  const dock=$('.dock'), grip=$('.grip');
  let hideTimer=0;
  function setStrip(open){
    clearTimeout(hideTimer);hideTimer=0;
    if(open === !dock.inert)return;
    dock.inert=!open;
    grip.setAttribute('aria-expanded',String(open));
    grip.setAttribute('aria-label',(open?'收起':'展开')+(album?.local?'地点照片':'沿途风景'));
  }
  function canHoverStrip(){
    return sc.open && !!stage.querySelector('.current') && !popup.open && !picker.open && !sc.classList.contains('single') && !sc.classList.contains('clean');
  }
  function hideSoon(delay){
    if(hideTimer || dock.inert)return;
    hideTimer=setTimeout(()=>{
      hideTimer=0;
      if(canHoverStrip() && !dock.querySelector(':focus-visible'))setStrip(false);
    },delay);
  }
  // Keep the bottom edge live even when all the thumbnails are off screen.
  // No transparent overlay intercepts clicks, swipes or the progress line.
  function hoverStrip(e){
    if(e.pointerType!=='mouse' || !canHoverStrip())return;
    const near=e.clientY>=sc.clientHeight-48 ||
      (e.clientY>=dock.offsetTop-10 && e.clientX>=dock.offsetLeft-12 && e.clientX<=dock.offsetLeft+dock.offsetWidth+12);
    if(near)setStrip(true);
    else hideSoon(240);
  }
  sc.addEventListener('pointermove',hoverStrip);
  sc.addEventListener('pointerleave',e=>{
    if(e.pointerType==='mouse' && canHoverStrip())hideSoon(240);
  });
  sc.addEventListener('pointerdown',e=>{
    if(e.pointerType==='touch') {clearTimeout(hideTimer);hideTimer=0;}
  });
  grip.onclick=()=>setStrip(dock.inert);
  popup.addEventListener('close',()=>{
    if(canHoverStrip() && matchMedia('(hover:hover) and (pointer:fine)').matches && !dock.matches(':hover'))hideSoon(240);
  });
  function center(node,instant=false) {
    if(!node) return;
    const p=node.parentElement;
    p.scrollTo({left:node.offsetLeft-(p.clientWidth-node.offsetWidth)/2,behavior:(instant||reduce.matches)?'instant':'smooth'});
  }
  function cancel(){
    clearTimeout(timeout);
    $('.line div').getAnimations().forEach(a=>a.cancel());
  }
  function schedule(){
    cancel();
    if(!sc.open || picker.open || popup.open || detailZoom || document.hidden || paused || !frame || !$('.status').hidden || sc.classList.contains('single')) return;
    const span=frame.info.width>3*frame.info.height?11500:6700;
    if(!reduce.matches) $('.line div').animate([{transform:'scaleX(0)'},{transform:'scaleX(1)'}],{duration:span,fill:'forwards'});
    timeout=setTimeout(()=>step(1),span);

  }
  function playback() {
    const k=$('.pause'),name=paused?'继续播放':'暂停播放';
    k.innerHTML=icon(paused?'play':'pause');k.title=name;k.setAttribute('aria-label',name);
    sc.classList.toggle('still',paused);schedule();
  }
  // Vector scenes. One second per place, with a shared moving sun.
  // Only the small canvas is repainted. No photo, font or animation downloads.
  function createLandmarkLoader(canvas) {
    const W=288,H=208,PI=Math.PI,TAU=PI*2,{abs,sin,cos}=Math;
    const clip=n=>Math.min(1,Math.max(n,0)),mix=(a,b,k)=>a+(b-a)*k;
    const soft=n=>{n=clip(n);return n*n*(3-2*n)};
    const gold='#ffc26f',ink='#f6f5ed',mid='#c9d1d2',quiet='#a1b0b8',bg='#151618';
    const weight=1.025;
    let c,phase,now,pulse;
    // Coordinates use the same 240 by 160 view as the approved design.
    function p(d,col=ink,w=2.95,fill=null,alpha=1){
      let line=new Path2D(d); c.save();c.globalAlpha*=alpha;
      if(fill){c.fillStyle=fill;c.fill(line)}
      if(w){c.strokeStyle=col;c.lineWidth=w*weight;c.stroke(line)}
      c.restore()
    }
    function circ(x,y,r,col,w=0,f=null,alpha=1){
      c.save(); c.globalAlpha*=alpha; c.beginPath();c.arc(x,y,r,0,TAU);
      if(!w||f){c.fillStyle=f||col;c.fill()}
      if(w){c.lineWidth=w*weight;c.strokeStyle=col;c.stroke()} c.restore()
    }
    function move(x,y,func,sx=1,sy=1){c.save();c.translate(x,y);c.scale(sx,sy);func();c.restore()}
    function mark(x,y,r,alpha=1){
      move(x,y,()=>p("M0 -7 Q1 -1 6 0 Q1 1 0 7 Q-1 1 -6 0 Q-1 -1 0 -7Z",gold,0,gold,alpha),r/6,r/6)
    }
    function gull(x,y,s=1){
      const h=5+1.4*sin(TAU*phase+0.05*x);
      move(x,y,()=>p('M-9 '+(-h)+'Q-3 -4 0 0Q3 -5 9 '+(-h),ink,2.4/s**.35),s,s)
    }
    function shine(x,y,w,h=0,col=mid,a=1.0){
      const off=sin(now*TAU/3+h);
      let l=w*(0.94+0.08*cos(now*TAU/3+h))
      p('M'+(x+off*2.4-l/2)+' '+y+'h'+l,col,2.55,null,a)
    }
    function water(x=120,y=137){
      shine(x-50,y,52,1);shine(x+2,y,30,2,gold);shine(x+55,y,45,4)
      shine(x-70,y+9,11,4,quiet); shine(x-24,y+9,46,0,quiet);shine(x+32,y+9,30,3,quiet)
    }
    function coast(){
      p('M14 125H226 M68 124L75 58H107L114 124 M68 57H114 M78 55V40H104V55 M71 40L91 27L111 40 M91 20V27')
      p('M91 72V82 M87 123V105H96V123 M83 49H99',gold,3)
      p('M158 113L184 82L207 113Z M143 113H216L206 124H155Z',ink,3)
      gull(45,51,1);water()
    }
    function ridge(){
      p('M11 119L74 47L108 83L151 27L228 119Z M52 73L76 64L90 72 M126 60L149 49L168 62L178 59 M108 83L88 106')
      gull(50,32,.76);water()
    }
    function arch(){
      p('M15 122H44C49 74 78 53 120 53C162 53 191 74 196 122H225 M51 122C64 48 176 48 189 122')
      p('M34 120V86 M59 78V54 M95 55V33 M145 55V33 M181 78V54 M206 120V86 M18 97Q120 -36 222 97',mid,2.8)
      water()
    }
    const pics=[coast,ridge,arch]
    const suns=[[173,45,15],[202,39,14],[120,22,12]]

    function sun(x,y,r,amount=1){
      c.save(); c.globalAlpha*=amount
      const a=c.globalAlpha; const g=c.createRadialGradient(x,y,0,x,y,r*2.35)
      g.addColorStop(0,'rgba(255,188,90,.18)');g.addColorStop(1,'rgba(255,173,71,0)');c.fillStyle=g;
      c.fillRect(x-r*2.36,y-r*2.36,r*4.72,r*4.72)
      c.globalAlpha=a;
      circ(x,y,r,gold)
      c.restore()
    }
    function getsun(i,t){let [x,y,r]=suns[i];return [x,y+1.4*sin(TAU*t),r*(1+.035*cos(TAU*t))]}
    const id=i=>((i%pics.length)+pics.length)%pics.length;
    function paint(t) {
      now=t;phase=t%1;pulse=.8+.2*sin(TAU*t);
      c.clearRect(0,0,W,H);
      const i=Math.floor(t);
      // A lower, softer arrival and a smooth hand-off of the light.
      for(const l of [i,i+1]){
        const age=t-l
        let entry=soft((age+.123)/.28),exit=soft((age-.725)/.26)
        const alpha=entry*(1-exit)
        if(alpha<.004)continue
        let adj=entry-1-exit, delta=mix(9,0,entry)-9*exit
        let scale=1.096+0.078*adj+0.005*sin(TAU*(age-.125))
        move(W/2,H/2+delta,()=>{
          c.globalAlpha=alpha
          c.translate(-120,-80)
          pics[id(l)]()
        },scale,scale)
      }
      // The next sun starts moving before the silhouette fades out.
      const prev=Math.floor(t+.24), pct=t+.24-prev
      let from=getsun(id(prev-1),t),to=getsun(id(prev),t)
      let bend=Math.min(20,6+Math.abs(from[0]-to[0])*.165)
      function sunpos(f){
        let k=soft(f),s=sin(PI*k)
        let r=mix(from[2],to[2],k)
        let x=mix(from[0],to[0],k)
        let y=mix(from[1],to[1],k)-bend*s
        return [x,y,r*(1-.63*s)]
      }
      move(W/2,H/2,()=>{
        c.translate(-120,-80)
        let v=pct/.36
        if(v>0 && v<1.25 && abs(from[0]-to[0])>26){
          const strength=sin(PI*clip(v/1.25))
          for(let k=1;k<5;k++){
            const pos=sunpos(v-k*.047)
            c.beginPath();c.arc(pos[0],pos[1],3.7-.68*k,0,TAU);c.fillStyle='rgba(255,196,112,'+strength*(.66-.13*k)+')';c.fill()
          }
        }
        const pos=sunpos(v)
        sun(...pos)
      },1.096,1.096)
    }

    let active=false,started=0,last=-Infinity,raf=0;
    function tick(ts) {
      if(!active || !sc.open || document.hidden)return;
      if(ts-last>=32){
        last=ts;
        const seconds=reduce.matches?0:Math.max(0,ts-started)/1000;
        paint(.32+seconds%pics.length);
      }
      if(!reduce.matches)raf=requestAnimationFrame(tick);
    }
    function sync(){
      cancelAnimationFrame(raf);
      if(!active || !sc.open || document.hidden)return;
      const dpr=Math.min(3,Math.max(1,devicePixelRatio||1));
      canvas.width=Math.round(W*dpr);
      canvas.height=Math.round(H*dpr);
      c=canvas.getContext('2d');
      if(!c)return;
      c.scale(dpr,dpr);
      c.lineCap='round';c.lineJoin='round';
      last=-Infinity;
      tick(performance.now());
    }
    document.addEventListener('visibilitychange',sync);
    reduce.addEventListener('change',sync);
    return on=>{
      if(on===active)return;
      active=on;
      if(on)started=performance.now();
      sync();
    };
  }
  const showLandmark=createLandmarkLoader($('.landmark'));
  function status(text,retry){
    const s=$('.status'),waiting=!!text && !retry;
    s.hidden=!text;
    s.classList.toggle('waiting',waiting);
    $('.landmark').hidden=!waiting;
    showLandmark(waiting);
    label('.status span',text);
    $('.status button').hidden=!retry;$('.status button').onclick=retry||null;
  }

  function updateDetails(){
    const p=frame.place, info=frame.info;
    const index=p.frames.indexOf(frame);
    const pic=$('.photo img');pic.alt=frame.title;pic.src=frame.src;
    label('.meta h2',frame.title);label('.meta p',album.collection?[info.city,info.place].filter(Boolean).join(' · '):[city.zh,p.en].filter(Boolean).join('  ·  '));
    const scope=album.collection?album.title:'本地点';
    label('.step span',scope+' '+num(index+1)+' / '+num(p.frames.length));
    for(const [key,dir] of [['.dprev','上一张'],['.dnext','下一张']]){
      const b=$(key);b.title=scope+dir;b.setAttribute('aria-label',b.title)
    }
    $('.step').hidden=p.frames.length<2;
    const tags=[dateOf(frame),info.cameraModel,info.focalLength && info.focalLength+' mm',info.aperture && 'ƒ/'+info.aperture,info.shutterSpeed,info.iso && 'ISO '+info.iso].filter(Boolean);
    $('.tags').replaceChildren(...tags.map(t=>el('span','',t)));
    $('.tags').hidden=!tags.length;library.actions();
  }
  function details(){
    if(!frame) return;
    if(detailZoom)magnify(false);
    cancel();updateDetails();if(!popup.open) popup.showModal();syncResolution();
  }
  function photosMode(){return album.local || stripMode==='photos' || (album.places||city.places).length===1}
  function paintStrip(){
    const photos=photosMode(),c=city;
    const places=album.places||c.places;
    $('.modes').hidden=album.local || places.length<2;
    $('.mode-photo').setAttribute('aria-pressed',String(photos));
    $('.mode-site').setAttribute('aria-pressed',String(!photos));
    $('.bar strong').hidden=!$('.modes').hidden;
    label('.bar strong',album.collection?album.title:album.sequence?'行程照片':photos?'地点照片':'沿途风景');
    rail.setAttribute('aria-label',photos?'切换照片':'切换地点');
    sc.classList.toggle('photos',photos);
    const list=album.sequence||c.frames;
    label('.stats',album.local?list.length+' 张':places.length+' 个地点 · '+list.length+' 张');
    rail.replaceChildren();
    const selected=photos?(album.positions?.get(frame)??at):places.indexOf(frame?.place);
    (photos?list:places).forEach((entry,i)=>{
      const f=photos?entry:entry.cover,k=el('button','place');
      const number=i+1;
      k.type='button';k.title=photos?f.title+' · '+number:entry.zh+' · '+entry.frames.length+' 张';
      k.setAttribute('aria-label',k.title);
      const pic=new Image();pic.alt='';pic.loading='lazy';pic.decoding='async';pic.fetchPriority='low';pic.src=f.thumb;
      k.append(pic);
      if(!photos)k.append(el('span','placeName',entry.zh),el('small','',entry.en));
      k.append(el('b','',num(photos?number:entry.frames.length)));
      k.setAttribute('aria-pressed',String(i===selected));
      k.onclick=()=>{
        if(photos && frame===entry)details();
        else if(!photos && frame?.place===entry){stripMode='photos';paintStrip()}
        else showFrame(f,c)
      };
      rail.append(k)
    });
    requestAnimationFrame(()=>center(rail.children[selected],true))
  }
  $('.mode-photo').onclick=()=>{stripMode='photos';paintStrip()};
  $('.mode-site').onclick=()=>{stripMode='places';paintStrip()};
  function setCity(c){
    const reuse=city&&album.sequence&&rail.childElementCount;
    city=c;label('.trip',c.tripTitle||album.title);
    for(const item of album.cities)item.control?.setAttribute('aria-pressed',String(item===c));
    $('.destination span').replaceChildren(...(c.country?[el('span','nation',c.country+' · ')]:[]),document.createTextNode(c.zh));
    countryKey.setAttribute('aria-label','选择地区，当前'+c.zh);
    countryKey.hidden=!!album.local;
    countryKey.disabled=album.cities.length<2;
    sc.classList.toggle('local',!!album.local);
    sc.classList.toggle('single',!!album.local && c.frames.length===1);
    grip.setAttribute('aria-label',(dock.inert?'展开':'收起')+'缩略栏');
    const name=album.local?c.places[0].zh:c.zh;
    label('h1',name);label('.english',album.local?'':c.en);
    $('h1').classList.toggle('long',name.length>5);
    if(!reuse)paintStrip()
  }
  async function display(c,i){
    cancel(); const id=++seq;
    if(pendingPreview){pendingPreview.removeAttribute('src');pendingPreview=null;}
    clearFocus();clearTimeout(queued);
    if(detailZoom){magnify(false);cancel()}
    const changed=city!==c, arrival=frame?.place!==c.frames[i].place;
    at=i; const f=frame=c.frames[i];
    if(changed)setCity(c);
    if(album.collection){
      label('.trip',[album.title,f.info.journey].filter(Boolean).join(' · '));
      const name=f.info.place||f.info.city||c.zh;
      label('h1',name);label('.english',f.info.placeEn);
      $('h1').classList.toggle('long',name.length>5)
    }
    const p=f.place;
    const old=stage.querySelector('.current');
    if(!old) status('正在载入照片…');else status('');
    const last=rail.querySelector('[aria-pressed=true]');
    const position=album.positions?.get(f)??i;
    const card=rail.children[photosMode()?position:(album.places||c.places).indexOf(p)];
    if(last!==card){last?.setAttribute('aria-pressed','false');card.setAttribute('aria-pressed','true');center(card);}
    const total=album.sequence?.length??c.frames.length;
    const scope=album.sequence?'行程':album.local?'':'地区';
    label('.count',(scope?scope+' ':'')+num(position+1)+' / '+num(total));
    label('.caption span',album.local ? (f.title.startsWith(p.zh+' · ')?f.title.slice(p.zh.length+3):f.title===p.zh?'照片详情':f.title) : f.title);label('time',dateOf(f));
    if(popup.open) updateDetails();
    const pic=pendingPreview=neighbours.get(f.src)||new Image();
    neighbours.delete(f.src);
    pic.fetchPriority='high';
    if(!pic.src)pic.src=f.src;
    try{await pic.decode();}catch{
      if(id===seq && sc.open)status('照片暂时未能加载',()=>display(c,i));
      return;
    }
    if(id!==seq || !sc.open) return;
    pendingPreview=null;status('');
    const layer=el('div','layer');pic.alt='';
    if(pic.naturalWidth>pic.naturalHeight*2.4) layer.classList.add('wide');
    if(pic.naturalHeight>pic.naturalWidth*1.1 || pic.naturalWidth>pic.naturalHeight*2.4 || pic.naturalWidth>pic.naturalHeight*1.05) {
      const bg=pic.cloneNode();bg.className='soft';layer.append(bg);
      layer.classList.add(pic.naturalHeight>pic.naturalWidth || layer.classList.contains('wide')?'fit':'land');
    }
    pic.className='image';layer.append(pic);
    old?.classList.remove('current');layer.classList.add('current');
    stage.insertBefore(layer,$('.shade'));
    if(!old && canHoverStrip())hideSoon(2400);
    tone(pic);
    if(!old||changed||arrival)showTitle();
    if(!album.collection)memo.save(album.path,f.thumb);
    if(old) setTimeout(()=>old.remove(),950);
    syncResolution();
    schedule();
  }
  function showFrame(f,fallback){
    const owner=album.owners?.get(f)||fallback;
    display(owner,owner.frames.indexOf(f))
  }
  function step(delta){
    if(!frame || sc.classList.contains('single')) return;
    if(popup.open){
      const frames=frame.place.frames;
      if(frames.length>1) display(city,city.frames.indexOf(frames[(frames.indexOf(frame)+delta+frames.length)%frames.length]));
      return;
    }
    if(album.sequence){
      const list=album.sequence;
      showFrame(list[(album.positions.get(frame)+delta+list.length)%list.length]);return
    }
    const i=at+delta, cs=album.cities;
    if(i<0 || i>=city.frames.length){
      const c=cs[(cs.indexOf(city)+delta+cs.length)%cs.length];
      display(c,i<0?c.frames.length-1:0);
    }else display(city,i);
  }
  function toggleClean(){
    if(detailZoom){magnify(false);return}
    const wasFit=sc.classList.contains('clean'),wasFill=sc.classList.contains('cover');
    sc.classList.toggle('cover',wasFit);
    fit(!wasFit&&!wasFill);syncResolution();
    if(!sc.classList.contains('clean'))showTitle();
  }
  async function open(){
    if(!sc.open) sc.showModal();
    clearFocus();trim();
    request?.abort();request=new AbortController();
    const sig=request.signal;
    sc.classList.remove('quiet','subtle');
    const panel=document.querySelector('.trip-veil');
    const local=panel && (panel.querySelector('[aria-label="地点相册"]') || (location.pathname.startsWith('/country/') && new URLSearchParams(location.search).get('view')==='photos'));
    const home=!local && !location.pathname.startsWith('/trip/');
    const paths=home?homeTrips():[];
    const path=home?'home:'+paths.join('|'):location.pathname+(local?location.search:'');
    if(home && !paths.length){status('暂时无法识别当前相册',open);return;}
    const active=document.querySelector('[aria-label="Album thumbnails"] button[aria-pressed=true] img')?.getAttribute('src')||memo.read(path);
    if(!local && album?.path===path && frame){
      const selected=active && album.cities.find(c=>c.frames.some(f=>f.thumb===active));
      if(selected) display(selected,selected.frames.findIndex(f=>f.thumb===active));
      else display(city,at);
      return;
    }
    status('正在载入影集…');
    const pending=request;
    const timer=setTimeout(()=>pending.abort('timeout'),home?45000:18000);
    try{
      const index=local?readPlace(panel):await indexed(home,paths,path,sig);
      if(sig.aborted || !sc.open) return;
      if(!home&&!local&&panel)tripSequence(index,panel);
      album=index;album.path=path;label('.trip',album.title);
      city=null;frame=null;grouped();
      // Use a landscape as the opening photograph. Respect an existing trip selection when entered from the gallery.
      const coverID=!local&&library.cover(home?paths[0]:path);
      const initial=active||(coverID?'/media/'+coverID+'/thumb':null);
      const chosen=album.cities.find(c=>c.frames.some(f=>f.thumb===initial));
      const c=chosen||album.cities[0];
      const landmark=c.places[0];
      const entry=chosen?c.frames.find(f=>f.thumb===initial):landmark.cover;
      display(c,c.frames.indexOf(entry));
      if(index.local) fillPlaceMetadata(index,sig);
    }catch{
      if(request===pending && sc.open && (!sig.aborted || sig.reason==='timeout')){
        pending.abort();
        status('暂时无法读取行程',open);
      }
    }finally{clearTimeout(timer);}
  }
  function leave(){
    if(picker.open)picker.close();
    else if(popup.open) popup.close();
    else if(sc.classList.contains('quiet'))quiet(false);
    else if(detailZoom)magnify(false);
    else if(sc.classList.contains('clean')||sc.classList.contains('cover')){sc.classList.remove('cover');fit(false);syncResolution();showTitle()}
    else sc.close();
  }
  $('.launch').onclick=()=>{if(!sc.open)open();};
  $('.back').onclick=()=>sc.close();
  $('.prev').onclick=$('.dprev').onclick=()=>step(-1);
  $('.next').onclick=$('.dnext').onclick=()=>step(1);
  $('.pause').onclick=()=>{paused=!paused;playback();};
  $('.full').onclick=toggleClean;
  $('.info').onclick=$('.caption').onclick=()=>{if(frame)details()};
  $('.photo').onclick=()=>{popup.close();if(!sc.classList.contains('clean'))toggleClean();paused=true;playback();};
  $('.x').onclick=()=>popup.close();
  popup.addEventListener('click',e=>{if(e.target===popup)popup.close();});
  popup.addEventListener('close',()=>{syncResolution();schedule();});
  sc.addEventListener('cancel',e=>{e.preventDefault();leave();});
  sc.addEventListener('close',()=>{
    clearTimeout(tapTimer);clearTimeout(fadeTimer);previousTap=null;fingers.clear();
    if(picker.open)picker.close();
    if(popup.open)popup.close();
    if(detailZoom)magnify(false);
    sc.classList.remove('quiet','subtle','cover');fit(false);
    if(frame && album && !album.home && location.pathname+ (album.local?location.search:'')===album.path){
      const hit=all(document,'.trip-veil [aria-label="Album thumbnails"] button').find(b=>b.querySelector('img')?.getAttribute('src')===frame.thumb);
      if(hit && hit.getAttribute('aria-pressed')!=='true')hit.click();
    }
    status('');cancel();++seq;request?.abort();clearFocus();trim();setStrip(true);
    pendingPreview?.removeAttribute('src');pendingPreview=null;
    for(const n of all(stage,'.layer'))n.remove();
    $('.photo img').removeAttribute('src');
    if(sc.classList.contains('clean')) toggleClean();
    syncResolution();
    if(album?.collection){const id=frame?.info?.id;album=city=frame=null;library.resume(id)}
  });
  document.addEventListener('visibilitychange',schedule);
  window.addEventListener('keydown',e=>{
    if(!sc.open||library.previewing()||e.ctrlKey||e.metaKey||e.altKey) return;
    if(e.key==='Escape'){e.stopImmediatePropagation();e.preventDefault();leave();return;}
    if(picker.open)return;
    if(e.key==='Tab'&&sc.classList.contains('quiet'))quiet(false);
    if(!$('.status').hidden && !stage.querySelector('.current'))return;
    if(e.key===' ' && shadow.activeElement?.tagName==='BUTTON' && shadow.activeElement.matches(':focus-visible'))return;
    if(!['ArrowLeft','ArrowRight',' ','f','F'].includes(e.key))return;
    e.stopImmediatePropagation();e.preventDefault();
    if(e.key.startsWith('Arrow'))step(e.key==='ArrowLeft'?-1:1);
    else if(!popup.open){if(e.key===' '){if(!sc.classList.contains('single')) $('.pause').click();}else toggleClean();}
  },true);
  function gestures(area,tap){
    let x=0,y=0,swiped=false;
    area.addEventListener('pointerdown',e=>{swiped=false;x=e.clientX;y=e.clientY;area.setPointerCapture(e.pointerId);});
    area.addEventListener('pointerup',e=>{
      const dx=e.clientX-x,dy=e.clientY-y;
      if(detailZoom){swiped=Math.hypot(dx,dy)>6;return;}
      swiped=Math.abs(dx)>36 && Math.abs(dx)>Math.abs(dy)*1.3;
      if(swiped)step(dx>0?-1:1);
    });
    area.addEventListener('click',e=>{if(swiped){e.stopImmediatePropagation();swiped=false;}else tap?.();},true);
  }
  gestures($('.photo'));
  for(const strip of [rail]) strip.addEventListener('wheel',e=>{
    if(Math.abs(e.deltaY)>Math.abs(e.deltaX) && strip.scrollWidth>strip.clientWidth){
      strip.scrollLeft+=e.deltaY; e.preventDefault();
    }
  },{passive:false});
    // The catalog is the only source for search, timeline and album membership.
  const library=(()=>{
    const remote=false;
    const endpoint='/_journey/collection';
    const node=el('journey-library');
    const root=node.attachShadow({mode:'open'}), q=s=>root.querySelector(s);
    const paths={
      prev:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',
      feature:'M3 4h18v16H3zM16 4v16M16 10h5M16 15h5',
      grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
      time:'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16M8 14h1m3 0h1m3 0h1M8 17h1m3 0h1',
      star:'M12 2.5l3 6.2 6.8 1-4.9 4.8 1.2 6.8-6.1-3.2-6.1 3.2 1.2-6.8-4.9-4.8 6.8-1z',
      cover:'M3 4h18v16H3zM3 16l5-5 5 5 3-3 5 5M16 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
      search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',close:'M6 6l12 12M6 18L18 6'
    };
    const glyph=k=>'<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.6" aria-hidden="true"><path d="'+paths[k]+'"/></svg>';
    const titles={time:'时间轴',star:'摄影精选',cover:'行程封面',search:'搜索'};
    function button(cls,text,fn,key,compact=false){
      const b=el('button',cls);
      b.type='button';b.title=text;b.setAttribute('aria-label',text);
      if(key)b.innerHTML=glyph(key);
      if(!compact)b.append(el('span','',text));
      b.onclick=fn;
      return b
    }
    root.innerHTML=`<style>
:host{--accent:#e8cda6;--line:#f8ead51f;--muted:#b4b0a9;color:#f4f1eb;font:14px/1.45 -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;pointer-events:auto}
*{box-sizing:border-box}
[hidden]{display:none!important}
button,select,input{appearance:none;-webkit-appearance:none;cursor:pointer;border:0;margin:0;padding:0;background:none;font:inherit;color:inherit}
button{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:42px;transition:color .18s,background .18s}
button:disabled{opacity:.48;cursor:wait}
button:focus-visible,select:focus-visible,label:focus-within{outline:2px solid var(--accent);outline-offset:-2px}
button:hover{color:var(--accent)}
nav{position:fixed;z-index:34;left:50%;transform:translateX(-50%);top:calc(clamp(20px,3vw,40px) + env(safe-area-inset-top));display:flex;white-space:nowrap;background:#151515e8;backdrop-filter:blur(15px);-webkit-backdrop-filter:blur(15px);border-radius:26px;border:1px solid #f3deb74d;color:#eee3d0;padding:0 3px;box-shadow:0 3px 18px #0002}
nav button{min-width:43px;padding:0 15px;font-size:13px;letter-spacing:.05em;border-radius:24px}
nav button:hover,.close:hover,.tab:hover{background:#ffffff0e}
.show-search{padding:0 10px;position:relative}
.show-search:before{content:'';position:absolute;left:0;height:16px;border-left:1px solid var(--line)}
dialog{position:fixed;margin:auto;inset:0;user-select:none;color:inherit;color-scheme:dark;background:#121314;border:1px solid var(--line);padding:0;border-radius:20px;width:min(1270px,94vw);height:min(970px,93dvh);max-width:100vw;max-height:100dvh;overflow:hidden;box-shadow:0 30px 90px #0007;--pad:clamp(18px,3vw,40px)}
dialog::backdrop{background:#06070ac9;backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px)}
section{display:flex;flex-direction:column;height:100%;overflow:hidden}
header,.tabs,.filters,label,.layouts,.trip-meta,.mini,.proof-actions,.piece-info,.month-title{display:flex;align-items:center}
header{gap:14px;padding:18px var(--pad) 0}
.tabs{gap:6px}
.tab{position:relative;font-weight:500;font-size:15px;padding:0 14px;white-space:nowrap;border-radius:8px;color:#c5c2bb}
.tab:first-child{margin-left:-10px}
.tab.imports{font-size:13px;color:var(--muted);margin-left:5px}
.tab.imports:before{content:'';position:absolute;left:-5px;height:15px;border-left:1px solid var(--line)}
.tab[aria-pressed=true]{color:var(--accent)}
.tab[aria-pressed=true]:after{content:'';position:absolute;bottom:0;width:1.6em;height:2px;border-radius:2px;background:currentColor}
label{gap:9px;border-radius:24px;background:#ffffff09;border:1px solid var(--line);height:42px;padding:0 16px;margin-left:auto;width:min(34vw,345px);color:#cec3b4}
input{flex:1;min-width:0;cursor:text;color:#f5f4f2;outline:0;user-select:text;-webkit-user-select:text;font-size:14px}
input::placeholder{color:#aba69e}
.close{width:42px;border-radius:50%;border:1px solid var(--line)}
.filters{flex:none;padding:12px var(--pad);gap:10px;border-bottom:1px solid var(--line);min-height:62px}
select,.return{background-color:#ffffff08;appearance:auto;color:#ded9d1;border:1px solid var(--line);font-size:13px;border-radius:9px;padding:0 10px;min-height:37px}
option{background:#222}
.filters b,.tile span,.tile small,.legend>*,.work span,.mini strong,.mini small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.filters b:empty{display:none}
.filters b{font-size:13px;font-weight:400;color:var(--accent)}
.return,output{flex:none}
output{margin-left:auto;font-size:13px;letter-spacing:.04em;font-variant-numeric:tabular-nums;color:var(--muted)}
.layouts{margin-left:6px;border-left:1px solid var(--line);padding-left:8px}
.layout,.piece-info button{min-width:42px;border-radius:50%;color:var(--muted)}
.layout[aria-pressed=true],.piece-info button:hover,.reset:hover,.change-hint:hover{color:var(--accent);background:#f4cd9012}
main,.film,.proof{overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#ffffff38 transparent}
main{padding:0 var(--pad) 40px;flex:1;min-height:0;overflow:auto;outline:0}
h2,.trips .tile span{font:400 23px/1.4 Georgia,"Songti SC","STSong",serif;letter-spacing:.035em;margin:0}
.month-title{gap:17px;margin:36px 0 18px;font-size:clamp(20px,2vw,27px);white-space:nowrap}
.month-title:first-child{margin-top:22px}
.rule{flex:1;height:1px;background:linear-gradient(90deg,#e8cda655,var(--line))}
.month-title small{font:13px/1.4 system-ui;color:var(--accent);min-width:0;overflow:hidden;text-overflow:ellipsis}
.grid{display:flex;flex-wrap:wrap;gap:22px 14px;--size:183px;--limit:348px}
article{position:relative;min-width:0}
.grid article{flex:var(--ratio) 1 calc(var(--ratio) * var(--size));max-width:min(100%,calc(var(--ratio) * var(--limit)))}
.tile{display:block;line-height:1.5;text-align:left;width:100%;border-radius:6px}
.tile:focus-visible{outline-offset:3px}
.tile img{display:block;width:100%;object-fit:cover;background:#232421;transition:filter .25s}
.grid img{aspect-ratio:var(--ratio);object-fit:contain;border-radius:6px;margin-bottom:10px}
.tile:enabled:hover img:not(.wash){filter:brightness(1.08)}
.tile small,.trip-meta small,.mini small,.legend small{font-size:12px;margin-top:3px;color:var(--muted)}
.favorite,.badge{position:absolute;right:0;bottom:0;border-radius:50%}
.favorite{width:44px;min-height:44px;color:#d0cbc0}
.favorite[aria-pressed=true],.piece-info .unstar{color:#f6cf87}
.favorite[aria-pressed=true] svg,.unstar svg{fill:currentColor}
.grid article:has(.favorite) .tile :is(span,small){margin-right:42px}
.badge{top:7px;right:7px;bottom:auto;border-radius:18px;background:#131312bf;padding:6px 10px;color:#fff6e9;font-size:12px;pointer-events:none}
.tile:disabled{opacity:1;cursor:default}
@media(hover:hover) and (pointer:fine){
  .grid article:has(.favorite) .tile :is(span,small){margin-right:0}
  .favorite{top:8px;right:8px;bottom:auto;width:38px;min-height:38px;background:#121315b0;backdrop-filter:blur(9px);-webkit-backdrop-filter:blur(9px);color:white;transition:opacity .2s,background .2s}
  article:not(:hover):not(:focus-within) .favorite[aria-pressed=false]{opacity:0}
  .favorite:hover{background:#211d16e8;color:var(--accent)}
}
.trips{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:22px;margin-top:24px}
.trips .tile span{font-size:21px;margin-top:13px}
.banner{position:relative;isolation:isolate;aspect-ratio:1.72;overflow:hidden;border-radius:8px;background:#252726}
.banner img{display:block;width:100%;height:100%;object-fit:cover;object-position:50% 43%}
.banner.uncut img:not(.wash){object-fit:contain;background:none}
.wash{position:absolute;inset:0;z-index:-1;filter:blur(24px) brightness(.6);transform:scale(1.18)}
.trip-meta{justify-content:space-between;min-height:38px}
.trip-meta small{margin:0}
.reset,.trip-meta .change-hint{font-size:13px;color:var(--accent)}
.reset,.change-hint{min-height:42px;padding-inline:10px;margin-right:-10px;border-radius:6px}
.proof{width:min(600px,92vw);height:fit-content;max-height:90dvh;border-radius:17px;overflow:auto;border:1px solid var(--line);background:#1c1d1d}
.proof::backdrop{background:#06070abd;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}
.proof-content{padding:clamp(15px,3vw,25px)}
.proof h2{margin-bottom:16px}
.mini{gap:13px;margin-top:18px}
.mini div{min-width:0}
.mini img{width:78px;height:58px;object-fit:cover;border-radius:6px}
.mini strong{font-size:16px;font-weight:500}
.proof-state{color:var(--muted);margin:15px 0;font-size:13px}
.proof-actions{gap:8px;justify-content:flex-end;padding-top:15px;border-top:1px solid var(--line)}
.proof-actions button{padding:0 22px;border-radius:24px;min-height:44px}
.apply{background:var(--accent);color:#201d16}
.apply:hover{background:#f8dfb8;color:#201d16}
.intro{min-height:100%;display:grid;place-content:center;justify-items:center;text-align:center;padding-top:24px}
.prints{display:flex;justify-content:center;margin-bottom:34px}
.prints img{width:clamp(78px,13vw,141px);aspect-ratio:4/5;object-fit:cover;border:4px solid #e5dfd2;box-shadow:0 16px 25px #0004;transform:rotate(-9deg)}
.prints img:nth-child(2){position:relative;z-index:1;margin-inline:-14%;transform:translateY(-9%)}
.prints img:nth-child(3){transform:rotate(9deg)}
.intro p{font-size:14px;color:var(--muted);margin:10px 0 23px}
.showcase{padding-block:20px;overflow:hidden}
.exhibit,.piece{display:grid;min-height:0;min-width:0;height:100%}
.exhibit{grid-template-columns:minmax(0,1fr) min(28%,266px);grid-template-rows:minmax(0,1fr);gap:24px}
.piece{grid-template-rows:minmax(0,1fr) auto;grid-template-columns:100%;gap:15px}
.print{display:block;min-height:0;background:#0a0b0c;border-radius:6px;overflow:hidden;cursor:zoom-in}
.print img{display:block;width:100%;height:100%;object-fit:contain}
.print:focus-visible{outline-offset:3px}
.piece-info{gap:7px}
.legend{min-width:0;margin-right:auto}
.legend h2{font-size:22px}
.number,.work small{font:13px Georgia,serif;color:var(--muted);white-space:nowrap;letter-spacing:.06em}
.number{margin:0 9px}
.piece-info .following,.piece-info .previous{border:1px solid var(--line)}
.film{position:relative;overflow:auto;display:flex;gap:10px;flex-direction:column}
.work{gap:12px;flex:none;justify-content:flex-start;min-width:0;padding:5px;border-radius:7px;border:1px solid transparent;text-align:left}
.work img{width:34%;aspect-ratio:1.33;object-fit:contain;background:#08090a;border-radius:4px;opacity:.74}
.work span{font-size:13px}
.work small{margin-left:auto;margin-right:4px}
.work:hover,.work[aria-pressed=true]{background:#f4cd9010}
.work[aria-pressed=true]{color:var(--accent);border-color:#e8cda685}
.work[aria-pressed=true] img,.work:hover img{opacity:1}
.notice,.empty,.again,.retry{color:var(--accent);text-align:center}
.empty{margin:13vh auto 16px;color:#c7c2b9}
.again{display:flex;justify-content:center;margin:auto;padding:0 20px;border-radius:30px;border:1px solid var(--line)}
.retry{text-decoration:underline;padding:0 12px}
:host([busy]) article{pointer-events:none}
@media(max-width:970px){
  .grid{--size:149px;--limit:328px}
  .tab{padding:0 12px}
  nav button span{display:none}
  nav button{padding:0 10px}
  .exhibit{gap:16px}
}
@media(max-width:760px){
  nav{transform:none;left:auto;right:max(16px,env(safe-area-inset-right));top:calc(16px + env(safe-area-inset-top))}
  nav button{min-width:42px;padding:0 10px}
  nav button span{display:none}
  :host([drill]) nav{top:calc(72px + env(safe-area-inset-top))}
  :host([drill]) nav button:not(.show-search){display:none}
  :host([drill]) .show-search:before{display:none}
  dialog{height:100dvh;width:100vw;border:none;border-radius:0;--pad:16px}
  header{flex-wrap:wrap;gap:10px;padding-top:calc(10px + env(safe-area-inset-top))}
  label{order:3;width:100%}
  input{font-size:16px}
  .tab{font-size:14px;padding:0 10px}
  .tab:first-child{margin-left:-6px}
  .close{margin-left:auto}
  .grid{--size:126px;--limit:284px;gap:18px 11px}
  .trips{grid-template-columns:1fr;gap:18px;margin-top:18px}
  .trips .tile span{font-size:19px;margin-top:11px}
  .grid .tile span{font-size:13px}
  .tile small{font-size:11px}
  .filters{gap:6px;padding-block:9px;min-height:56px}
  .filters select{padding:0 6px;min-height:40px}
  .layouts{margin-left:0;padding-left:3px}
  .month-title,.month-title:first-child{margin:18px 0 12px;gap:10px}
  .month-title small{font-size:12px}
  main{padding-bottom:calc(32px + env(safe-area-inset-bottom))}
  .showcase{padding-block:14px max(14px,env(safe-area-inset-bottom))}
  .mini img{width:64px;height:48px}
  .piece-info{gap:4px}
  .number{margin:0 4px;font-size:12px}
  .legend h2{font-size:19px}
  .legend small{font-size:11px}
}
@media(max-width:760px) and (min-height:521px){
  .exhibit{grid-template-columns:100%;grid-template-rows:minmax(0,1fr) auto}
  .film{flex-direction:row;gap:6px}
  .work{width:clamp(76px,21vw,104px);padding:3px}
  .work img{width:100%;aspect-ratio:1.2}
  .work span,.work small{display:none}
}
@media(max-width:374px){
  nav button{min-width:39px;padding:0 8px}
  .tab{font-size:13px;padding:0 6px}
  output{font-size:12px;letter-spacing:0}
  .filters:has(.layouts:not([hidden])) output{position:absolute;clip-path:inset(50%)}
  .layout,.piece-info button{min-width:40px}
  .layouts{margin-left:auto}
  .grid{--size:105px}
}
@media(max-height:520px) and (orientation:landscape){
  :host([gallery]) nav{display:none}
  dialog{width:100vw;height:100dvh;border-radius:0;--pad:max(18px,env(safe-area-inset-left),env(safe-area-inset-right))}
  header{padding-top:6px;gap:4px;flex-wrap:nowrap}
  label{order:0;width:auto;min-width:0;flex:1}
  .tab{font-size:13px;padding:0 8px}
  .filters{padding-block:4px;min-height:44px}
  .grid{--size:120px}
  .trips{grid-template-columns:repeat(2,minmax(0,1fr))}
  .showcase{padding-block:8px max(8px,env(safe-area-inset-bottom))}
  .month-title{margin:10px 0}
  .piece{gap:6px}
  .legend h2{font-size:17px}
  .proof-content{padding:14px 22px;display:grid;grid-template-columns:1fr 1fr;gap:10px 18px}
  .proof h2{grid-column:1/-1;margin:0;font-size:18px}
  .proof .banner{grid-row:2/4}
  .mini,.proof-state{margin:0}
  .proof-actions{grid-column:1/-1;padding-top:8px}
}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}

    </style>
    <nav aria-label="照片浏览"></nav>
    <dialog aria-label="旅行照片库">
      <section>
        <header>
          <div class="tabs" role="group" aria-label="照片视图"></div>
          <label>${glyph('search')}<input type="search" aria-label="搜索照片" placeholder="搜索地点、行程、日期或相机" autocomplete="off" spellcheck="false"></label>
        </header>
        <div class="filters">
          <button class="return">返回行程</button>
          <select class="year" aria-label="年份"></select>
          <select class="month" aria-label="月份"></select>
          <b></b><output></output>
        </div>
        <div class="notice" role="status" hidden></div>
        <main tabindex="0" aria-label="浏览照片"></main>
      </section>
    </dialog>`;
    const dialog=q('dialog'), field=q('input'), year=q('.year'), month=q('.month'), main=q('main');
    const tabs=new Map(), originals=new WeakMap(), defaults=new Map();
    let prefs={stars:[],covers:{}}, starred=new Set(),ready=false,busy=false,revision=0;
    let data=[],byID=new Map(),trips=new Map(),mode='time',pick='',offset=0,returnTo='',loaded=false;
    let failure='', loadError=false;
    const thumb=id=>'/media/'+id+'/thumb';
    const date=r=>/^\d{4}-\d\d-\d\d/.test(r.takenAt||'')?r.takenAt.slice(0,10):'';
    // Keep 年/月/日 in names. Only a complete calendar token is a date filter.
    const normalize=v=>String(v).normalize('NFKC').toLowerCase().replace(/[\s·,，。_\-/.]+/g,'');
    function searchTerm(word){
      const s=word.normalize('NFKC'), pad=x=>x.padStart(2,'0');
      if(s==='日期未知')return r=>!date(r);
      let m=s.match(/^(\d{4})(?:年|[-/.])(\d{1,2})(?:(?:月|[-/.])(\d{1,2})日?|月)?$/)
        ||s.match(/^(\d{4})(\d\d)(\d\d)?$/);
      if(m){
        const prefix=m[1]+'-'+pad(m[2])+(m[3]?'-'+pad(m[3]):'');
        return r=>date(r).startsWith(prefix)
      }
      m=s.match(/^(\d{4})年$/);
      if(m)return r=>date(r).startsWith(m[1]+'-');
      m=s.match(/^(\d{1,2})月(?:(\d{1,2})日?)?$/);
      if(m)return r=>date(r).slice(5).startsWith(pad(m[1])+(m[2]?'-'+pad(m[2]):''));
      m=s.match(/^(\d{1,2})日$/);
      if(m)return r=>date(r).slice(8)===pad(m[1]);
      const term=normalize(s);
      return r=>!term||rowsFor.get(r).some(v=>v.includes(term))
    }
    const rowsFor=new Map(), images=new Map();
    function index({rows}){
      if(loaded)return;
      for(const r of rows){
        if(!trips.has(r.trip)) trips.set(r.trip,[]);
        trips.get(r.trip).push(r);
        if(byID.has(r.id))continue;
        byID.set(r.id,r);data.push(r);
        rowsFor.set(r,[r.journey,r.country,r.nation,r.city,r.cityEn,r.region,r.place,r.placeEn,r.site,r.title,r.cameraModel,date(r)].filter(Boolean).map(normalize))
      }
      data.sort((a,b)=>(b.takenAt||'').localeCompare(a.takenAt||''));
      for(const y of new Set(data.map(r=>date(r).slice(0,4)||'?')))year.add(new Option(y==='?'?'日期未知':y+' 年',y));
      loaded=true
    }
    year.add(new Option('全部年份',''));
    function months(){
      const old=month.value;
      month.replaceChildren(new Option('全部月份',''));
      const ms=new Set(data.filter(r=>date(r).startsWith(year.value)).map(r=>date(r).slice(5,7)).filter(Boolean));
      for(const m of [...ms].sort())month.add(new Option(Number(m)+' 月',m));
      month.value=ms.has(old)?old:'';
      month.disabled=year.value==='?'
    }
    function covers(){
      for(const a of all(document,'a.journey-row')){
        const slug=a.getAttribute('href')?.split('/')[2],img=a.querySelector('img');
        if(!slug||!img)continue;
        const src=img.getAttribute('src');
        if(!imgPath.test(src))continue;
        if(!originals.has(img))originals.set(img,src);
        const orig=originals.get(img);
        defaults.set(slug,orig);
        const id=prefs.covers[slug];
        const next=id && imgPath.test(thumb(id)) && (!loaded||trips.get(slug)?.some(r=>r.id===id))?thumb(id):orig;
        if(src!==next)img.setAttribute('src',next)
      }
    }
    async function requestState(change){
      if(!remote){
        const key='journey-demo-collection-v1',s=JSON.parse(localStorage.getItem(key)||'{"stars":[],"covers":{}}');
        if(change){
          const {type,id,trip,enabled}=change;
          if(type==='star')s.stars=enabled?[...new Set([...s.stars,id])]:s.stars.filter(k=>k!==id);
          else if(enabled)s.covers[trip]=id;
          else delete s.covers[trip];
          localStorage.setItem(key,JSON.stringify(s))
        }
        return s
      }
      const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),8500);
      try{
        const resp=await fetch(endpoint,{credentials:'same-origin',redirect:'error',cache:'no-store',signal:ac.signal,
          ...(change?{method:'POST',headers:{'Content-Type':'application/json','X-Journey-Action':'edit'},body:JSON.stringify(change)}:{})});
        if(!resp.ok)throw Error('settings');
        const state=await resp.json();
        if(!Array.isArray(state.stars)||!state.covers)throw Error('format');
        return state
      }finally{clearTimeout(timer)}
    }
    async function sync(change){
      if(busy || (change&&!ready))return;
      const id=++revision;
      if(change){busy=true;root.host.setAttribute('busy','')}
      try{
        const s=await requestState(change);
        if(id!==revision)return;
        prefs=s;starred=new Set(s.stars);ready=true;failure='';
        if(change?.type==='cover'&&pick===change.trip&&mode==='cover'&&dialog.open)select('cover')
      }catch{
        if(id!==revision)return;
        ready=false;failure=change?'保存未确认，请重新同步':'暂时无法读取精选和封面'
      }finally{
        if(id===revision){
          busy=false;root.host.removeAttribute('busy');covers();actions();
          if(dialog.open)render(true)
        }
      }
    }
    function edit(r,type,enabled){
      if(!busy)return sync({type,trip:r.trip,id:r.id,enabled})
    }
    function actionsFor(box,r){
      if(!r){box.replaceChildren();return}
      if(failure){box.replaceChildren(button('retry',failure+' · 重试',()=>sync()));return}
      if(!ready)return;
      const star=starred.has(r.id),cover=prefs.covers[r.trip]===r.id;
      const fav=button('star',star?'已精选':'加入精选',()=>edit(r,'star',!star),'star');
      const set=button('cover',cover?'恢复自动封面':'设为行程封面',()=>proofCover(r,!cover),'cover');
      fav.setAttribute('aria-pressed',String(star));set.setAttribute('aria-pressed',String(cover));
      box.replaceChildren(fav,set)
    }
    const bar=el('journey-actions'),tools=bar.attachShadow({mode:'open'}), buttons=el('div','curate');
    const style=el('style','',`
      :host{position:absolute;left:12px;top:12px;z-index:2;pointer-events:auto}
      .curate{display:flex;gap:6px}button{display:inline-flex;align-items:center;gap:5px;font:12px -apple-system,"PingFang SC",sans-serif;color:white;background:#161616c9;cursor:pointer;border:1px solid #fff3;min-height:40px;border-radius:30px;padding:0 12px}
      button:hover{background:#302e2b}button[aria-pressed=true]{color:#f4d29e}
      .star[aria-pressed=true] svg{fill:currentColor}
      @media(hover:hover) and (pointer:fine){
        :host(:not(:hover):not(:focus-within)) button[aria-pressed=false]{opacity:.76}
        button:not(.retry) span{display:none}
        button:not(.retry){min-width:40px;padding:0 10px}
      }
    `);
    tools.append(style,buttons);
    let active='',stageNode=null;
    function row(src){
      const id=src?.split('/')[2];
      const trip=location.pathname.split('/')[2];
      return trips.get(trip)?.find(r=>r.id===id)||byID.get(id)
    }
    function actions(){
      if(stageNode)actionsFor(buttons,row(active));
      if(frame)actionsFor($('.curate'),frame.info?.trip?frame.info:row(frame.thumb))
    }
    function attach(){
      const hasBack=!!document.querySelector('.map-up');
      node.toggleAttribute('drill',hasBack);
      node.toggleAttribute('gallery',!!document.querySelector('.trip-veil'));
      covers();
      const now=document.querySelector('.trip-veil [data-gallery-stage]');
      const src=now?.querySelector('button[aria-pressed] img')?.getAttribute('src')||'';
      if(now===stageNode&&src===active)return;
      active=src;stageNode=now;
      if(!src){bar.remove();return}
      now.append(bar);actions();
      if(!loaded)directory().then(index).then(actions).catch(()=>{})
    }
    const ratio=r=>r.width>0&&r.height>0?r.width/r.height:1.5;
    const locationName=r=>r.place||r.title||r.city||r.journey;
    const placeLine=r=>[r.city!==locationName(r)?r.city:r.country,date(r).replaceAll('-','.')].filter(Boolean).join('  ·  ');
    const picture=(r,cls='')=>{
      const img=new Image();img.alt='';img.className=cls;img.loading='lazy';img.decoding='async';
      img.src=thumb(r.id);return img
    };
    const automatic=rs=>rs.find(r=>thumb(r.id)===defaults.get(r.trip))||rs.find(r=>r.tripPosition===1)||rs[0];
    const selectedCover=rs=>rs.find(r=>r.id===prefs.covers[r.trip])||automatic(rs);
    function banner(r){
      const area=el('div','banner'), img=picture(r);
      if(Math.abs(ratio(r)-1.72)>.055){
        const backdrop=picture(r,'wash');
        area.classList.add('uncut');area.append(backdrop)
      }
      area.append(img);return area
    }
    function coverCard(rs){
      const photo=selectedCover(rs),key=photo.trip,manual=prefs.covers[key]===photo.id;
      const card=el('article'), link=button('tile',photo.journey,()=>select('cover',key));
      const meta=el('div','trip-meta');
      link.prepend(banner(photo));
      link.setAttribute('aria-label','更换封面 · '+photo.journey);
      meta.append(el('small','',rs.length+' 张  ·  '+(manual?'手动封面':'自动封面')));
      if(manual)meta.append(button('reset','恢复自动',()=>proofCover(photo,false)));
      else meta.append(button('change-hint','更换封面',()=>select('cover',key)));
      card.append(link,meta);return card
    }

    // The same preview and undo work from a trip, the library and the immersive detail.
    const proof=el('dialog','proof');
    proof.setAttribute('aria-label','预览行程封面');
    root.append(proof);
    proof.onclick=e=>{if(e.target===proof&&!busy)proof.close()};
    proof.oncancel=e=>{if(busy)e.preventDefault()};
    let toastTimer;
    const toast=el('journey-feedback'),toastRoot=toast.attachShadow({mode:'open'});
    const toastStyle=el('style','',`
      :host{position:fixed;left:50%;transform:translateX(-50%);bottom:max(24px,calc(12px + env(safe-area-inset-bottom)));pointer-events:auto;z-index:1000;display:flex;align-items:center;gap:20px;padding:2px 16px 2px 20px;white-space:nowrap;background:#292724;color:#fff;border-radius:14px;border:1px solid #ffedcf40;box-shadow:0 5px 32px #0008;font:14px system-ui}
      button{font:inherit;background:none;color:#f2ce92;border:none;cursor:pointer;min-height:44px;min-width:44px}
    `);
    function notify(message,undo){
      clearTimeout(toastTimer);
      toastRoot.replaceChildren(toastStyle,el('span','',message));
      toast.setAttribute('role','status');
      if(undo)toastRoot.append(button('undo','撤销',undo));
      (popup.open?popup:dialog.open?dialog:sc.open?sc:root).append(toast);
      toastTimer=setTimeout(()=>toast.remove(),8500)
    }
    function proofCover(r,enabled){
      if(!ready||busy||proof.open)return;
      const rs=trips.get(r.trip);if(!rs)return;
      const old=rs.find(v=>v.id===prefs.covers[r.trip]);
      const candidate=enabled?r:automatic(rs), expected=enabled?r.id:undefined;
      const box=el('div','proof-content'), sample=banner(candidate), mini=el('div','mini');
      const tip=el('p','proof-state',enabled?'确认后将同步更新行程卡片和列表缩略图。':'将使用相册自动选定的封面。');
      tip.setAttribute('role','status');
      const action=el('div','proof-actions');
      const back=button('cancel','取消',()=>proof.close());
      const submit=button('apply',enabled?'设为封面':'恢复自动',async()=>{
        if(busy||!ready)return;
        if((prefs.covers[r.trip]||undefined)!==(old?.id||undefined)){
          tip.textContent='封面已更新，请关闭后重新选择。';submit.disabled=true;return
        }
        submit.disabled=back.disabled=true;
        tip.textContent='正在保存…';
        await edit(r,'cover',enabled);
        if(!ready||prefs.covers[r.trip]!==expected){
          tip.textContent='未确认保存结果，请关闭后重新同步。';back.disabled=false;return
        }
        proof.close();
        if(dialog.open)main.focus({preventScroll:true});
        notify(enabled?'行程封面已更新':'已恢复自动封面',async()=>{
          if(busy)return;
          if(!ready||prefs.covers[r.trip]!==expected){notify('封面已变化，请重新查看');return}
          toast.remove();
          await edit(old||r,'cover',!!old);
          notify(ready&&prefs.covers[r.trip]===old?.id?'已撤销封面更改':'撤销未确认，请重新同步')
        })
      });
      submit.disabled=true;
      const img=sample.querySelector('img:not(.wash)');
      img.loading='eager';
      img.onload=()=>{if(proof.contains(img))submit.disabled=false};
      img.onerror=()=>{tip.textContent='预览加载失败，请重新选择。';submit.disabled=true};
      if(img.complete&&img.naturalWidth)submit.disabled=false;
      const sampleTitle=el('div','');
      sampleTitle.append(el('strong','',r.journey),el('small','',rs.length+' 张  ·  '+locationName(candidate)));
      mini.append(picture(candidate),sampleTitle);
      action.append(back,submit);
      box.append(el('h2','',enabled?'封面预览':'恢复自动封面'),sample,mini,tip,action);
      toast.remove();proof.replaceChildren(box);proof.showModal()
    }

    function monthGrid(body,list){
      const groups=new Map();
      list.forEach((r,i)=>{
        const key=date(r).slice(0,7);
        if(!groups.has(key))groups.set(key,[]);
        groups.get(key).push({r,i})
      });
      const current=pick?selectedCover(trips.get(pick)):null;
      for(const [period,rows] of groups){
        const title=period?period.slice(0,4)+' 年 '+Number(period.slice(5))+' 月':'日期未知';
        const label=el('h2','month-title',title), grid=el('div','grid');
        const cities=[...new Set(rows.map(({r})=>r.city).filter(Boolean))];
        label.append(el('span','rule'),el('small','',(cities.length===1?cities[0]+'   ·   ':'')+rows.length+' 张'));
        body.append(label,grid);
        for(const {r,i} of rows){
          const card=tile(r,locationName(r),()=>pick?proofCover(r,true):view(list,i),placeLine(r));
          card.style.setProperty('--ratio',ratio(r));
          if(pick){
            const active=r===current, selectButton=card.querySelector('.tile');
            selectButton.disabled=!ready||prefs.covers[pick]===r.id;
            selectButton.setAttribute('aria-label',(active?'当前封面':'预览封面')+' · '+locationName(r));
            if(active)card.append(el('small','badge',prefs.covers[pick]?'当前封面':'自动封面'))
          }else{
            const has=starred.has(r.id);
            const b=button('favorite',has?'取消精选':'加入精选',()=>edit(r,'star',!has),'star',true);
            b.disabled=!ready;b.setAttribute('aria-pressed',String(has));card.append(b)
          }
          grid.append(card)
        }
      }
    }
    let displayID='',gridMode=false;
    const switcher=el('div','layouts');
    for(const [grid,name,key] of [[false,'作品展','feature'],[true,'缩略图','grid']]){
      const toggle=button('layout',name,()=>{gridMode=grid;render()},key,true);
      switcher.append(toggle)
    }
    q('.filters').append(switcher);
    function emptyExhibit(body){
      const intro=el('div','intro'),prints=el('div','prints');
      prints.setAttribute('aria-hidden','true');
      for(const rs of [...trips.values()].slice(0,3))prints.append(picture(selectedCover(rs)));
      intro.append(prints,el('h2','','挑选第一张作品'),el('p','','点亮照片上的星标，在这里浏览精选作品。'),
        button('again','去时间轴挑选',()=>select('time')));
      body.append(intro)
    }
    function exhibit(list){
      const panel=el('div','exhibit'),piece=el('div','piece'),film=el('div','film'),head=el('div','piece-info');
      const stage=button('print','打开作品',()=>view(list,i)), legend=el('div','legend');
      const name=el('h2'),meta=el('small'),number=el('span','number');
      const star=button('unstar','取消精选',()=>{
        if(!busy&&ready){
          displayID=(list[i+1]||list[i-1]||list[i]).id;
          edit(list[i],'star',false)
        }
      },'star',true);
      star.disabled=!ready;star.setAttribute('aria-pressed','true');
      const prev=button('previous','上一张作品',()=>move(-1),'prev',true);
      const next=button('following','下一张作品',()=>move(1),'next',true);
      prev.hidden=next.hidden=list.length===1;
      name.setAttribute('aria-live','polite');
      legend.append(name,meta);head.append(legend,star,number,prev,next);
      piece.append(stage,head);panel.append(piece,film);
      let i=-1,upgrade;
      function display(k,center=true){
        if(i===k)return;
        film.children[i]?.setAttribute('aria-pressed','false');
        i=k;
        const r=list[i],selected=film.children[i];
        displayID=r.id;selected.setAttribute('aria-pressed','true');
        const current=picture(r);current.loading='eager';
        // Keep the thumbnail in place until a sharper preview has decoded.
        clearTimeout(upgrade);
        if((window.devicePixelRatio||1)>1||innerWidth>880){
          upgrade=setTimeout(async()=>{
            if(!current.isConnected)return;
            const large=new Image();large.alt=current.alt;large.decoding='async';
            large.src='/media/'+r.id+'/large';
            try{await large.decode()}catch{return}
            if(current.isConnected)current.replaceWith(large)
          },140)
        }
        current.alt=locationName(r);
        stage.replaceChildren(current);stage.title='放大查看 · '+locationName(r);
        stage.setAttribute('aria-label',stage.title);
        name.textContent=locationName(r);meta.textContent=placeLine(r);
        number.textContent=num(i+1)+' / '+num(list.length);
        if(center)requestAnimationFrame(()=>{
          if(!film.isConnected)return;
          film.scrollLeft=selected.offsetLeft+(selected.clientWidth-film.clientWidth)/2;
          film.scrollTop=selected.offsetTop+(selected.clientHeight-film.clientHeight)/2
        })
      }
      function move(delta){display((i+delta+list.length)%list.length)}
      list.forEach((r,k)=>{
        const b=button('work',locationName(r),()=>display(k),'',true);
        b.setAttribute('aria-pressed','false');
        b.append(picture(r),el('span','',locationName(r)),el('small','',num(k+1)));film.append(b)
      });
      panel.onkeydown=e=>{
        if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
          e.preventDefault();move(e.key==='ArrowRight'?1:-1);
          if(film.contains(root.activeElement))film.children[i].focus({preventScroll:true})
        }
      };
      display(Math.max(0,list.findIndex(r=>r.id===displayID)));
      return panel
    }
    function render(keep=false){
      if(mode==='import')return;
      const y=year.value,m=month.value,query=field.value.trim().split(/\s+/).filter(Boolean).map(searchTerm);
      const top=keep?main.scrollTop:0, focus=root.activeElement?.closest('article')?.dataset.id;
      for(const [k,b] of tabs)b.setAttribute('aria-pressed',String(k===mode));
      year.hidden=month.hidden=mode==='cover';q('.return').hidden=!pick;
      q('.filters b').textContent=pick?trips.get(pick)[0].journey:'';
      const list=data.filter(r=>{
        if(pick&&r.trip!==pick)return false;
        if(mode==='star'&&!starred.has(r.id))return false;
        if(mode!=='cover'&&((y==='?'?!!date(r):!date(r).startsWith(y))||(m&&date(r).slice(5,7)!==m)))return false;
        return query.every(match=>match(r))
      });
      const note=q('.notice');
      note.hidden=!failure;note.replaceChildren(document.createTextNode(failure),button('retry','重试',()=>sync()));
      const body=document.createDocumentFragment();
      const overview=mode==='cover'&&!pick;
      const matches=new Set(list.map(r=>r.trip));
      const n=overview?matches.size:list.length;
      q('output').textContent=!loaded?'':n+(overview?' 段行程':' 张照片');
      switcher.hidden=mode!=='star'||!n;
      switcher.children[0].setAttribute('aria-pressed',String(!gridMode));
      switcher.children[1].setAttribute('aria-pressed',String(gridMode));
      main.classList.toggle('showcase',mode==='star'&&!!n&&!gridMode);
      if(!loaded){
        body.append(el('p','empty',loadError?'照片索引暂时不可用':'正在整理照片…'));
        if(loadError)body.append(button('again','重新加载',load))
      }else if(!n){
        if(mode==='star'&&!starred.size){
          if(ready)emptyExhibit(body);
          else body.append(el('p','empty',failure||'正在同步精选…'))
        }else body.append(el('p','empty','没有符合条件的照片'),button('again','清除筛选',()=>select(mode,pick,true)))
      }else if(overview){
        const grid=el('div','trips');
        for(const [key,rs] of trips)if(matches.has(key))grid.append(coverCard(rs));
        body.append(grid)
      }else if(mode==='star'&&!gridMode)body.append(exhibit(list));
      else monthGrid(body,list);
      main.replaceChildren(body);main.scrollTop=top;
      if(keep&&focus)main.querySelector('article[data-id="'+focus+'"] .favorite')?.focus({preventScroll:true})
    }
    function tile(r,title,fn,meta){
      const card=el('article'), b=button('tile',title,fn);
      card.dataset.id=r.id;
      let img=images.get(r.id);
      if(!img){
        img=picture(r);images.set(r.id,img)
      }
      b.prepend(img);b.append(el('small','',meta));card.append(b);
      return card
    }
    const inbox=null;
    // One in-memory view per tab and cover picker. No search history in URLs or on disk.
    const views=new Map();
    function remember(){
      if(mode!=='import'&&loaded)views.set(mode+'/'+pick,{
        text:field.value,y:year.value,m:month.value,top:main.scrollTop
      })
    }
    function select(k,key='',clear=false){
      if(dialog.open)remember();
      mode=k;inbox?.open(k==='import');
      for(const [t,b] of tabs)b.setAttribute('aria-pressed',String(k===t));
      pick=key;
      const saved=!clear&&views.get(k+'/'+key);
      field.value=saved?.text||'';year.value=saved?.y||'';months();month.value=saved?.m||'';
      render();
      main.scrollTop=saved?.top||0
    }
    function load(){
      loadError=false;render();
      directory().then(index).then(()=>{months();covers();actions();render(true)}).catch(()=>{loadError=true;render()})
    }
    function show(k){
      if(sc.open||dialog.open)return;
      dialog.showModal();select(k==='search'?'time':k);if(!loaded)load();sync();
      if(k==='search'){field.focus();field.select()}
      else tabs.get(mode).focus({preventScroll:true})
    }
    let previousPlayback;
    function view(rows,i){
      offset=main.scrollTop;returnTo=rows[i].id;
      if(mode==='star')displayID=returnTo;
      previousPlayback=paused;paused=true;playback();
      const title=mode==='star'?'摄影精选':field.value?'搜索结果':'时间轴';
      const p={zh:title,en:'',frames:[]};
      p.frames=rows.map(r=>({thumb:thumb(r.id),src:'/media/'+r.id+'/large',info:r,title:r.title||r.place||r.city,place:p}));
      p.cover=p.frames[i];
      const c={zh:title,places:[p],frames:p.frames};
      dialog.close();
      if(!host.isConnected){host.classList.add('library-only');document.body.append(host)}
      request?.abort();clearFocus();trim();
      album={collection:true,home:true,local:true,path:'collection',title,cities:[c]};city=frame=null;
      sc.classList.remove('quiet','subtle');label('.back span','返回'+title);
      $('.back').setAttribute('aria-label','返回'+title);
      $('.back svg').outerHTML=icon('prev');
      sc.showModal();grouped();display(c,i)
    }
    function resume(id){
      if(mode==='star'&&id){displayID=id;returnTo=id}
      paused=previousPlayback;playback();
      $('.back').setAttribute('aria-label','返回');
      $('.back svg').outerHTML=icon('map');
      label('.back span',host.classList.contains('inline')?'返回相册':'返回地图');
      if(host.classList.contains('library-only')){host.classList.remove('library-only');host.remove()}
      dialog.showModal();render();main.scrollTop=offset;
      main.querySelector('article[data-id="'+returnTo+'"] button, .print')?.focus({preventScroll:true})
    }
    for(const k of ['time','star','search'])q('nav').append(button('show-'+k,titles[k],()=>show(k),k,k==='search'));
    for(const k of ['time','star','cover']){
      const tab=button('tab '+k,titles[k],()=>select(k));tabs.set(k,tab);q('.tabs').append(tab)
    }
    const importTab=q('.tab.imports');
    if(importTab)q('.tabs').append(importTab);
    q('header').append(button('close','关闭照片库',()=>dialog.close(),'close',true));
    q('.return').onclick=()=>select('cover');
    year.onchange=()=>{months();render()};month.onchange=()=>render();field.oninput=()=>render();
    dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
    dialog.oncancel=e=>{if(pick){e.preventDefault();select('cover')}};
    window.addEventListener('keydown',e=>{
      if(proof.open){e.stopImmediatePropagation();return}
      if(sc.open || e.isComposing)return;
      if(dialog.open){
        if(main.classList.contains('showcase')&&mode==='star'&&!e.target.matches?.('input,select')&&
           !root.activeElement?.matches('input,select')&&['ArrowLeft','ArrowRight'].includes(e.key)){
          main.querySelector('.exhibit')?.onkeydown?.(e);
        }
        if(mode==='import'){e.stopImmediatePropagation();return}
        if(e.key==='Escape'&&field.value){e.preventDefault();field.value='';render()}
        e.stopImmediatePropagation();return
      }
      if(document.querySelector('dialog[open]')||e.target.closest?.('input,textarea,select,[contenteditable]'))return;
      if(((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k')||e.key==='/'){
        e.preventDefault();show('search')
      }
    },true);
    document.body.append(node);
    window.addEventListener('focus',()=>sync());
    window.addEventListener('pageshow',e=>{if(e.persisted)sync()});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});
    sync();
    return {attach,actions,resume,previewing:()=>proof.open,cover:path=>prefs.covers[path.split('/')[2]]}
  })();

  function attach(){
    library.attach();
    if(album?.collection)return;
    const anchor=document.querySelector('.journey-trigger')||document.querySelector('.trip-veil header');
    if(!anchor){if(host.isConnected){if(sc.open)sc.close();host.remove();}return;}
    const inTrip=anchor.tagName==='HEADER';
    if(!host.isConnected || host.parentElement!==(inTrip?anchor:anchor.parentElement)){
      host.classList.toggle('inline',inTrip);
      host.style.margin=inTrip?'0':'20px 0 0 12px';
      if(inTrip)anchor.appendChild(host);else anchor.after(host);
      $('.back span').textContent=inTrip?'返回相册':'返回地图';
    }
  }
  const masthead=el('style','',`
    @media(max-width:760px){
      body:has(journey-library) > header > p{display:none}
      body:has(journey-library) > header > a .label{display:none}
      body:has(journey-library) > header > a{padding-top:9px}
    }
    @media(max-width:360px){body:has(journey-library) > header > a > span:first-child{font-size:13px;letter-spacing:.18em}}
  `);
  document.head.append(masthead);
  markerPreviews();playback();attach();
  new MutationObserver(attach).observe(document.body,{childList:true,subtree:true});
})();
