import type { MapMarker } from '@/lib/types/travel'

export type Point = {x: number; y: number}
export type Pin = Point & { item: MapMarker }
export type Group = Point & { items: Pin[]; key: string }
export type Box = {left: number; right: number; top: number; bottom: number}

export function nearFace(lng: number, lat: number, center: {lng:number; lat:number}) {
  const d = Math.PI / 180
  return Math.sin(center.lat*d)*Math.sin(lat*d) +
    Math.cos(center.lat*d)*Math.cos(lat*d)*Math.cos((lng-center.lng)*d) > Math.cos(88*d)
}

// Cluster in CSS pixels. Merge the nearest pair then retest the weighted
// centre, so a dense chain doesn't swallow every pin along a coastline.
export function cluster(pins: Pin[], gap: number): Group[] {
  const groups = pins.map(p => ({x:p.x, y:p.y, items:[p], key:p.item.id}))
  for (;;) {
    let a = -1, b = -1, best = gap*gap
    for (let i=0; i<groups.length; i++) {
      const p=groups[i]
      for (let j=i+1; j<groups.length; j++) {
        const q=groups[j]
        const distance = (p.x-q.x)**2 + (p.y-q.y)**2
        if (distance < best) { best=distance; a=i; b=j }
      }
    }
    if (a < 0) return groups
    const p=groups[a], q=groups[b], n=p.items.length, m=q.items.length
    p.x=(p.x*n+q.x*m)/(n+m)
    p.y=(p.y*n+q.y*m)/(n+m)
    p.items.push(...q.items)
    p.key=p.items.map(t=>t.item.id).sort().join('|')
    groups.splice(b,1)
  }
}

export const clamp = (x:number, lo:number, hi:number) => Math.max(lo,Math.min(x,hi))

// Try a fan facing the largest available space. At tight edges a sheet is
// preferable to an offscreen or overlapping target.
export function fan(group: Group, box: Box): Point[] | null {
  const n=group.items.length
  if (n<2 || n>8) return null
  const span=Math.min(1.65*Math.PI,(n-1)*Math.PI/3)
  const radius=Math.max(72,64/(2*Math.sin(span/(2*(n-1)))))
  const aim=Math.atan2((box.top+box.bottom)/2-group.y,(box.left+box.right)/2-group.x)
  for (let i=0;i<24;i++){
    const start=aim+Math.ceil(i/2)*(i%2?-1:1)*Math.PI/12-span/2
    const nodes=group.items.map((_,j)=>{
      const angle=start+j*span/(n-1)
      return {x:group.x+Math.cos(angle)*radius,y:group.y+Math.sin(angle)*radius}
    })
    if(nodes.every(p=>p.x>=box.left+30 && p.x<=box.right-30 &&
      p.y>=box.top+29 && p.y<=box.bottom-29)) return nodes
  }
  return null
}

export type Photo = {count:number; thumb:string; years:string}
export type AlbumIndex = Record<string, Photo>

export function mapPhotos(): Promise<AlbumIndex> {
  return new Promise(resolve=>{
    document.dispatchEvent(new CustomEvent('journey:map-request',{detail:resolve}))
  })
}
