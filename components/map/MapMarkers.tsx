'use client'

import { useEffect, useState, useRef, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { useMap } from './map-context'
import { cluster, nearFace, fan, clamp, mapPhotos, type Group, type Box, type Pin, type Point, type AlbumIndex } from '@/lib/map/pins'

const xy = ({x,y}:Point):CSSProperties => ({left:x,top:y})
const hit = (a:Box,b:Box) => a.left<b.right && a.right>b.left && a.top<b.bottom && a.bottom>b.top
const square = (p:Point,r:number) => ({left:p.x-r,top:p.y-r,right:p.x+r,bottom:p.y+r})

function viewport(): Box {
  const b={left:0,right:innerWidth,top:innerHeight<500?54:78,bottom:innerHeight}
  const panel=document.querySelector('.anim-drill,.trip-veil')?.getBoundingClientRect()
  if(panel) {
    if(panel.width>innerWidth*.9)b.bottom=panel.top
    else b.left=panel.right+4
  }
  return b
}

function labelPosition(p:Point, name:string, radius:number, taken:Box[], view:Box) {
  const width=Math.min(164,Array.from(name).reduce((s,c)=>s+(c.charCodeAt(0)>255?14:8),10))
  const gap=radius+6
  for(const [side,x,y] of [
    ['east',p.x+gap,p.y-11],['west',p.x-gap-width,p.y-11],
    ['south',p.x-width/2,p.y+gap],['north',p.x-width/2,p.y-gap-22],
  ] as const){
    const box={left:x,top:y,right:x+width,bottom:y+22}
    if(x<view.left || box.right>view.right || y<view.top || box.bottom>view.bottom || taken.some(other=>hit(box,other)))continue
    taken.push(box)
    return side
  }
  return 'none'
}

function Thumb({src}:{src?:string}){
  if(!src)return <span className="atlas-fallback" />
  return <img key={src} alt="" src={src} draggable={false} decoding="async"
    onError={e=>{e.currentTarget.hidden=true}} />
}

export function MapMarkers(){
  const {map,loaded,markers}=useMap()
  const router=useRouter()
  const [groups,setGroups]=useState<Group[]>([])
  const [notes,setNotes]=useState<Pin[]>([])
  const [photos,setPhotos]=useState<AlbumIndex>({})
  const [spread,setSpread]=useState('')
  const [tip,setTip]=useState('')
  const [hot,setHot]=useState('')
  const [preview,setPreview]=useState('')
  useEffect(()=>{
    if(!hot||tip||!matchMedia('(hover:hover)').matches){setPreview('');return}
    const t=setTimeout(()=>setPreview(hot),200)
    return ()=>{clearTimeout(t);setPreview('')}
  },[hot,tip])
  const [choices,setChoices]=useState<Pin[]>([])
  const chooser=useRef<HTMLDialogElement>(null)
  const [bounds,setBounds]=useState<Box>({left:0,right:0,top:0,bottom:0})

  useEffect(()=>{
    let active=true
    const refresh=()=>{void mapPhotos().then(index=>{if(active)setPhotos(index)})}
    document.addEventListener('journey:map-ready',refresh)
    refresh()
    return ()=>{active=false;document.removeEventListener('journey:map-ready',refresh)}
  },[markers])

  useEffect(()=>{
    if(!map || !loaded)return
    let frame=0
    const paint=()=>{
      frame=0
      const center=map.getCenter(),globe=map.getZoom()<5
      const pins:Pin[]=[],landmarks:Pin[]=[]
      for(const item of markers){
        if(globe&&!nearFace(item.lng,item.lat,center))continue
        const {x,y}=map.project([item.lng,item.lat])
        if(!Number.isFinite(x+y)||x<0||x>innerWidth||y<0||y>innerHeight)continue
        const pin={x,y,item}
        if(item.href)pins.push(pin)
        else landmarks.push(pin)
      }
      const selected=pins.find(p=>p.item.kind==='location'&&p.item.active)
      const others=selected? pins.filter(p=>Math.hypot(p.x-selected.x,p.y-selected.y)>55):pins
      const gap=markers[0]?.kind==='country'?45:innerWidth<768?57:64
      const result=cluster(others,gap)
      if(selected)result.unshift({...selected,key:selected.item.id,items:[selected]})
      setGroups(result)
      setNotes(landmarks)
    }
    const move=()=>{if(!frame)frame=requestAnimationFrame(paint)}
    const reset=()=>{setHot('');setSpread('');setTip('')}
    const measure=()=>{setBounds(viewport());move()}
    const resize=new ResizeObserver(measure)
    const panel=document.querySelector('.anim-drill,.trip-veil')
    if(panel)resize.observe(panel)
    chooser.current?.close()
    reset();measure()
    map.on('movestart',reset);map.on('move',move);map.on('resize',measure);map.on('moveend',measure)
    return ()=>{
      resize.disconnect();cancelAnimationFrame(frame)
      map.off('movestart',reset);map.off('move',move);map.off('resize',measure);map.off('moveend',measure)
    }
  },[map,loaded,markers])

  useEffect(()=>{
    const row=(event:Event)=>event.target instanceof Element?event.target.closest<HTMLAnchorElement>('.anim-drill li a[href]'):null
    const over=(event:Event)=>{const link=row(event);if(link)setHot(link.getAttribute('href')||'')}
    const out=(event:Event)=>{if(row(event))setHot('')}
    const clear=(event:Event)=>{
      if(event.target instanceof Element&&event.target.closest('.atlas-pin,.atlas-tip,.map-choices'))return
      setTip('');setSpread('')
    }
    document.addEventListener('pointerover',over);document.addEventListener('pointerout',out)
    document.addEventListener('focusin',over);document.addEventListener('focusout',out)
    document.addEventListener('pointerdown',clear)
    return ()=>{
      document.removeEventListener('pointerover',over);document.removeEventListener('pointerout',out)
      document.removeEventListener('focusin',over);document.removeEventListener('focusout',out)
      document.removeEventListener('pointerdown',clear)
    }
  },[])
  useEffect(()=>{
    if(!hot)return
    const links=Array.from(document.querySelectorAll<HTMLAnchorElement>('.anim-drill li a[href]'))
      .filter(link=>link.getAttribute('href')===hot)
    for(const link of links){
      link.dataset.mapHighlight='true'
      const panel=link.closest('.anim-drill')
      if(panel && !panel.matches(':hover,:focus-within')){
        const r=link.getBoundingClientRect(),box=panel.getBoundingClientRect()
        if(r.bottom>box.bottom||r.top<box.top)panel.scrollTop+=r.top-box.top-(box.height-r.height)/2
      }
    }
    return ()=>{for(const link of links)delete link.dataset.mapHighlight}
  },[hot])
  useEffect(()=>{
    if(!spread&&!tip)return
    const close=(e:KeyboardEvent)=>{
      if(e.key==='Escape'&&!document.querySelector('dialog[open]')){
        e.preventDefault();setSpread('');setTip('')
      }
    }
    window.addEventListener('keydown',close,true)
    return ()=>window.removeEventListener('keydown',close,true)
  },[spread,tip])
  useEffect(()=>{if(choices.length)chooser.current?.showModal()},[choices])

  if(!map||!loaded)return null
  const open=groups.find(g=>g.key===spread)
  const nodes=open&&fan(open,bounds)
  const occupied=groups.map(g=>square(g,g.items[0].item.kind==='country'?10:28))

  function expand(g:Group){
    if(!map)return
    setTip('')
    if(g.key===spread){setSpread('');return}
    const extent=Math.max(...g.items.map(p=>Math.hypot(p.x-g.x,p.y-g.y)))
    const zoom=map.getZoom(),max=map.getMaxZoom()
    if(zoom<max-.1 && extent*2**(max-zoom)>30){
      const padding={left:bounds.left,right:innerWidth-bounds.right,top:bounds.top,bottom:innerHeight-bounds.bottom}
      map.easeTo({center:map.unproject([g.x,g.y]),padding,zoom:Math.min(max,zoom+clamp(Math.log2(82/extent),1.25,4)),duration:520},{albumCluster:true})
    }else if(fan(g,bounds))setSpread(g.key)
    else setChoices(g.items)
  }

  function renderPin(g:Group,pos:Point,leaf=false){
    const many=g.items.length>1
    const focused=g.items.find(p=>p.item.href===hot)
    const item=(focused||g.items[0]).item
    const href=item.href!, world=item.kind==='country'
    const photo=photos[href], active=item.kind==='location'&&item.active
    const count=photo?.count
    const label=item.label+(world&&count?' · '+count+' 张':'')
    const side=many||leaf||active?'none':labelPosition(pos,label,world?10:28,occupied,bounds)
    const showTip=tip===href&&!many
    const name=many?g.items.length+(world?' 个国家':' 个地点')+'，展开':item.label+(count?'，'+count+' 张照片':'')
    return <div key={g.key} className="atlas-anchor" style={xy(pos)} data-hot={!!focused||showTip} data-leaf={leaf}>
      <button type="button" className="atlas-pin" aria-label={name} data-kind={item.kind}
        data-active={!!active} data-group={many?g.items.length:undefined} data-href={!many?href:undefined}
        aria-expanded={many?open===g:undefined}
        onPointerEnter={e=>{if(e.pointerType!=='touch'&&!many)setHot(href)}}
        onPointerLeave={e=>{if(e.pointerType!=='touch')setHot('')}}
        onFocus={e=>{if(!many&&e.currentTarget.matches(':focus-visible'))setHot(href)}}
        onBlur={()=>setHot('')}
        onDoubleClick={e=>e.stopPropagation()}
        onClick={e=>{
          e.stopPropagation()
          if(many){expand(g);return}
          if(item.kind==='city'&&!showTip&&e.detail!==0&&
            (matchMedia('(hover:none)').matches||(e.nativeEvent as PointerEvent).pointerType==='touch')){
            setTip(href);setHot(href);return
          }
          setTip('');setSpread('');router.push(href,{scroll:false})
        }}>
        {many?<span className="atlas-count">{g.items.length}</span>:world||active?
          <span className="atlas-dot"/>:<span className="atlas-photo"><Thumb src={photo?.thumb}/></span>}
        {!active&&(!many||focused)&&<span className="atlas-label" data-side={side}>{label}</span>}
      </button>
    </div>
  }
  const peek=tip||preview
  const activeIndex=open?.items.findIndex(p=>p.item.href===peek)??-1
  const tapped=nodes&&open&&activeIndex>=0
    ? {...nodes[activeIndex],items:[open.items[activeIndex]]}
    : groups.find(g=>g.items.length===1&&g.items[0].item.href===peek)
  const previewPos=tapped?{left:clamp(tapped.x,bounds.left+112,bounds.right-112),
    top:clamp(tapped.y-86<bounds.top?tapped.y+30:tapped.y-86,bounds.top,bounds.bottom-58)}:undefined
  return createPortal(<>
    <div className="atlas" data-spread={!!nodes} aria-label="旅行地图" role="group">
      {notes.filter(n=>!occupied.some(o=>hit(o,square(n,20)))).map(n=>{
        const side=labelPosition(n,n.item.label,8,occupied,bounds)
        return side==='none'?null:<span key={n.item.id} className="atlas-note" style={xy(n)}>
          <span className="atlas-label" data-side={side}>{n.item.label}</span></span>
      })}
      {groups.map(g=>renderPin(g,g))}
      {open&&nodes&&<>
        <svg className="atlas-legs" width="100%" height="100%" aria-hidden="true">
          {nodes.map((p,i)=><line key={i} x1={open.x} y1={open.y} x2={p.x} y2={p.y} />)}
        </svg>
        {nodes.map((p,i)=>renderPin({...p,items:[open.items[i]],key:'leaf:'+open.items[i].item.id},p,true))}
      </>}
      {tapped&&!tip&&photos[peek]&&<div className="atlas-tip atlas-peek" aria-hidden="true" style={previewPos}>
        <Thumb src={photos[peek].thumb}/><span>{tapped.items[0].item.label}
          <small>{photos[peek].years}{photos[peek].count} 张照片</small></span>
      </div>}
      {tapped&&tip&&<button type="button" className="atlas-tip" style={previewPos}
        onClick={()=>router.push(tip,{scroll:false})}>
        <Thumb src={photos[tip]?.thumb}/><span>{tapped.items[0].item.label}<small>{photos[tip]?.count?photos[tip].count+' 张 · ':''}进入地区 →</small></span>
      </button>}
    </div>
    <dialog ref={chooser} aria-label="选择地图地点" className="map-choices" onClose={()=>setChoices([])}
      onClick={e=>{if(e.target===e.currentTarget)chooser.current?.close()}}>
      <div><header><strong>{choices.length} 个地点</strong>
      <button type="button" aria-label="关闭" onClick={()=>chooser.current?.close()}>×</button></header>
      {choices.map(({item})=><button type="button" key={item.id} onClick={()=>{
        chooser.current?.close();router.push(item.href!,{scroll:false})
      }}>{item.label}<span>→</span></button>)}</div>
    </dialog>
  </>,map.getCanvasContainer())
}
