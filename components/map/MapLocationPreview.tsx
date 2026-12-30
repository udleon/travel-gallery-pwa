'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { Popup } from 'maplibre-gl'
import { useMap } from './map-context'
import { mapPhotos, type Photo } from '@/lib/map/pins'

export function MapLocationPreview({lng,lat,name,album}:{
  lng:number; lat:number; name:string
  album?:{href:string;thumbnail:string;caption:string}
}){
  const {map,loaded}=useMap()
  const router=useRouter()
  const [container,setContainer]=useState<HTMLElement>()
  const [photo,setPhoto]=useState<Photo>()
  const href=album?.href.split('&view=')[0]
  useEffect(()=>{
    if(!href)return
    let alive=true
    const update=()=>{void mapPhotos().then(data=>{if(alive)setPhoto(data[href])})}
    update();document.addEventListener('journey:map-ready',update)
    return ()=>{alive=false;document.removeEventListener('journey:map-ready',update)}
  },[href])
  useEffect(()=>{
    if(!map||!loaded)return
    let cancelled=false,popup:Popup|undefined
    void import('maplibre-gl').then(({Popup})=>{
      if(cancelled)return
      const el=document.createElement('div')
      popup=new Popup({className:'poi-preview',closeButton:false,closeOnClick:false,
        focusAfterOpen:false,offset:19,maxWidth:'none',padding:{top:65,bottom:10,left:10,right:10}})
        .setLngLat([lng,lat]).setDOMContent(el).addTo(map)
      setContainer(el)
    })
    return ()=>{cancelled=true;popup?.remove()}
  },[map,loaded,lng,lat])
  if(!container)return null
  const show=()=>{
    const unhandled=document.dispatchEvent(new CustomEvent('journey:map-show',{detail:href,cancelable:true}))
    if(unhandled&&album)router.push(album.href,{scroll:false})
  }
  return createPortal(<div className="atlas-place">
    {album&&<Link href={album.href} scroll={false} prefetch={false} aria-label={name+'相册'}>
      <img alt="" src={photo?.thumb||album.thumbnail} onError={e=>{e.currentTarget.hidden=true}}/>
    </Link>}
    <div>
      <strong>{name}</strong>
      {album?<><small>{photo?photo.count+' 张照片':album.caption}</small>
        <Link href={album.href} scroll={false} prefetch={false}>查看相册</Link>
        {photo&&<button type="button" onClick={show}>沉浸影集 →</button>}</>:<small>暂无关联影像</small>}
    </div>
  </div>,container)
}
