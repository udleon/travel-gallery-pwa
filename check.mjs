// This test works in a generated temporary library only. It never scans a user directory.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mkdtempSync,mkdirSync,readFileSync,writeFileSync,readdirSync,rmSync } from 'node:fs'
import { createRequire } from 'node:module'
const require=createRequire(import.meta.url)
const sharp=createRequire(require.resolve('next/package.json'))('sharp')
const run=(root)=>execFileSync(process.execPath,[fileURLToPath(new URL('./demo.mjs',import.meta.url)),'--local',root],{stdio:'pipe'})
const dir=mkdtempSync(join(tmpdir(),'gallery-check-'))
try{
  const originals=join(dir,'Original','Beacon')
  mkdirSync(originals,{recursive:true})
  const config=join(dir,'gallery.json')
  const place={name:'Beacon',title:'Harbour',date:'2024-06-01',lat:29,lng:-33}
  const manifest=patch=>writeFileSync(config,JSON.stringify({country:'Isles',places:[{...place,...patch}]}))
  manifest({name:'../other'})
  assert.throws(()=>run(dir))
  manifest({lat:100})
  assert.throws(()=>run(dir))
  manifest({})
  const noOutput=()=>assert.deepEqual(readdirSync(dir).sort(),['Original','gallery.json'])
  assert.throws(()=>run(dir))
  noOutput()
  writeFileSync(join(originals,'corrupt.jpg'),'not an image')
  assert.throws(()=>run(dir))
  noOutput()
  const unavailable={...place,name:'Missing',lat:12,lng:11}
  writeFileSync(config,JSON.stringify({country:'Isles',places:[unavailable,place]}))
  const jpeg=await sharp({create:{width:320,height:160,channels:3,background:'#546684'}}).jpeg().withMetadata({orientation:6}).toBuffer()
  for(const name of ['a.jpg','b.JPG'])writeFileSync(join(originals,name),jpeg)
  assert.match(run(dir).toString(),/photos: 1 previews: 3 skipped: 2/)
  assert.throws(()=>run(dir))
  assert.deepEqual(readFileSync(join(originals,'a.jpg')),jpeg)
  const db=new DatabaseSync(join(dir,'Database','travel.db'),{readOnly:true})
  try{
    const pin=db.prepare('select latitude,longitude from countries').get()
    assert.deepEqual([pin.latitude,pin.longitude],[place.lat,place.lng])
    const {id,width,height}=db.prepare('select * from media').get()
    assert.deepEqual([width,height],[160,320])
    for(const folder of ['thumbnails','large','uhd']){
      const dest=join(dir,'Web',folder)
      assert.deepEqual(readdirSync(dest),[id+'.jpg'])
      const meta=await sharp(join(dest,id+'.jpg')).metadata()
      assert.deepEqual([meta.width,meta.height,meta.exif],[160,320,undefined])
    }
  }finally{db.close()}
  console.log('PASS local album, orientation, deduplication, empty and corrupt input, unavailable folders, paths and safe retries')
}finally{rmSync(dir,{force:true,recursive:true})}
