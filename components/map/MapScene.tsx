'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { MapMouseEvent } from 'maplibre-gl'
import { useMap, type MapView } from './map-context'
import { insetPadding, overviewPadding, overviewZoom } from '@/lib/map/camera'

type Position = {center:[number,number]; zoom:number; start:number; padding:{top:number;bottom:number;left:number;right:number}; width:number; height:number}
const history = new Map<string,Position>()
let suppressUntil=0

export function MapScene({parent,...props}:MapView & {
  parent?:{href:string;label:string;dismissPlace?:boolean}
}){
  const {map,setView}=useMap()
  const router=useRouter()
  const href=parent?.href, dismiss=parent?.dismissPlace
  const signature=JSON.stringify(props)

  useEffect(()=>{
    const key=location.pathname+location.search
    const apply=()=>{
      const view=JSON.parse(signature) as MapView
      const camera=view.camera
      if(camera.overview){
        camera.zoom=overviewZoom(innerWidth,innerHeight)
        camera.padding=overviewPadding(innerWidth,innerHeight)
      }else if(camera.inset)camera.padding=insetPadding(camera.inset,innerWidth,innerHeight)
      const previous=history.get(key)
      if(previous){
        camera.center=previous.center;camera.zoom=previous.zoom
        if(innerWidth===previous.width&&innerHeight===previous.height)camera.padding=previous.padding
        delete camera.bounds
      }
      setView(view)
    }
    apply()
    let timer=0
    const resize=()=>{clearTimeout(timer);timer=window.setTimeout(apply,160)}
    window.addEventListener('resize',resize)
    return ()=>{clearTimeout(timer);window.removeEventListener('resize',resize)}
  },[signature,setView])

  useEffect(()=>{
    const key=location.pathname+location.search
    const trip=key.startsWith('/trip/')
    const dest=href||(trip?'/':undefined)
    const enabled=!!dest||key==='/'
    let leaving=false
    const go=(path:string)=>{
      if(leaving||!path.startsWith('/')||path.startsWith('//'))return
      leaving=true
      suppressUntil=performance.now()+700
      router.push(path,{scroll:false})
    }
    const blocked=()=>!!(document.fullscreenElement||document.querySelector('dialog[open],:modal'))
    const escape=(e:KeyboardEvent)=>{
      if(!href||e.key!=='Escape'||e.repeat||e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||
        e.shiftKey||e.isComposing||blocked())return
      if(e.target instanceof Element&&e.target.closest('input,textarea,select,[contenteditable],[role="dialog"]'))return
      e.preventDefault();go(href)
    }
    window.addEventListener('keydown',escape)
    if(!map||!enabled)return ()=>window.removeEventListener('keydown',escape)
    const blank=(e:MapMouseEvent)=>{
      if(e.originalEvent.target!==map.getCanvas()||!dest||blocked()||performance.now()<suppressUntil)return
      e.preventDefault();go(dest)
    }
    const start=history.get(key)?.start
    let homeZoom=start, before=map.getZoom(), manual=false, pinch=false, moved=false
    const manualEvent=(e:unknown)=>{
      const type=(e as {originalEvent?:Event}).originalEvent?.type
      return type==='wheel'||type?.startsWith('touch')
    }
    // Some MapLibre releases omit originalEvent for animated wheel zoom.
    // Capture the initial scale before the first animation frame.
    let wheelStart:number|undefined, wheelAt=-Infinity
    const wheel=(e:WheelEvent)=>{
      if(!e.deltaY||blocked())return
      if(performance.now()-wheelAt>550||wheelStart===undefined)wheelStart=map.getZoom()
      wheelAt=performance.now()
    }
    const canvas=map.getCanvasContainer()
    canvas.addEventListener('wheel',wheel,{capture:true,passive:true})
    const begin=()=>{
      const scroll=wheelStart!==undefined&&performance.now()-wheelAt<550
      before=scroll?wheelStart!:map.getZoom();manual=scroll;pinch=false
    }
    const change=(event:unknown)=>{
      if(!manualEvent(event))return
      manual=true
      if((event as {originalEvent?:Event}).originalEvent?.type.startsWith('touch'))pinch=true
    }
    const drag=()=>{moved=true}
    const done=(event:unknown)=>{
      const zoom=map.getZoom(),cluster=(event as {albumCluster?:boolean}).albumCluster
      const user=manual||moved||cluster||!!(event as {originalEvent?:Event}).originalEvent
      const gesture=manual||manualEvent(event)
      manual=false;moved=false;wheelStart=undefined
      if(leaving||key!==location.pathname+location.search)return
      if(!user){if(homeZoom===undefined)homeZoom=zoom;return}
      const origin=homeZoom??before
      if(gesture&&!blocked()&&performance.now()>suppressUntil){
        // Keep the last useful view when a zoom gesture crosses a route boundary.
        if(dest&&zoom<before-.04&&zoom<=origin-1.05){go(dest);return}
        if(pinch&&zoom>before+.85&&!dismiss&&!trip){
          const c=map.project(map.getCenter())
          const pins=Array.from(document.querySelectorAll<HTMLElement>('.atlas-pin[data-href]'))
            .filter(pin=>{const r=pin.getBoundingClientRect();return Math.hypot(r.left+r.width/2-c.x,r.top+r.height/2-c.y)<58})
          if(pins.length===1&&pins[0].dataset.href){go(pins[0].dataset.href);return}
        }
      }
      const center=map.getCenter()
      const {top=0,bottom=0,left=0,right=0}=map.getPadding()
      history.set(key,{center:[center.lng,center.lat],zoom,start:origin,
        padding:{top,bottom,left,right},width:innerWidth,height:innerHeight})
      homeZoom=origin
    }
    map.on('zoomstart',begin);map.on('zoom',change);map.on('dragstart',drag);map.on('moveend',done)
    if(dest)map.on('dblclick',blank)
    if(dismiss)map.on('click',blank)
    return ()=>{
      window.removeEventListener('keydown',escape)
      canvas.removeEventListener('wheel',wheel,true)
      map.off('zoomstart',begin);map.off('zoom',change);map.off('dragstart',drag);map.off('moveend',done)
      if(dest)map.off('dblclick',blank)
      if(dismiss)map.off('click',blank)
    }
  },[map,router,href,dismiss,signature])

  if(!parent)return null
  return (
    <Link className="map-up" href={parent.href} scroll={false} prefetch={false}
      aria-keyshortcuts="Escape" aria-label={'返回'+parent.label} title={'返回'+parent.label+' (Esc)'}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M20 12H4m7-7-7 7 7 7" stroke="currentColor" strokeWidth="1.7"
          strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
      <span>返回{parent.label}</span>
    </Link>
  )
}
