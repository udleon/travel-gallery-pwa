// Seed an isolated illustration set or index explicitly selected local JPEG folders.
import { existsSync, lstatSync, realpathSync, readdirSync } from 'node:fs'
import { resolve, sep } from 'node:path'
import { landscape } from './landscape.mjs'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { DatabaseSync, backup } from 'node:sqlite'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
// pnpm isolates Next's optional Sharp dependency. Also accept a direct installation.
let sharpPath
try { sharpPath = require.resolve('sharp') }
catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error
  sharpPath = createRequire(require.resolve('next/package.json')).resolve('sharp')
}
const sharp = require(sharpPath)
const digest = b => createHash('sha256').update(b).digest('hex')
const base=realpathSync(fileURLToPath(new URL('.', import.meta.url)))
const local=process.argv[2]==='--local'
if(process.argv.length!==(local?4:2))throw Error('Use pnpm demo or pnpm album /absolute/path')
const root=(local?realpathSync(process.argv[3]):base+'/.demo')+sep
const places=[
  {name:'灯塔湾',title:'潮汐来信',en:'Beacon Bay',date:'2024-05-18',lat:36.9,lng:-30.5},
  {name:'云岭',title:'山间小住',en:'Cloud Peak',date:'2025-09-16',lat:35.7,lng:-31.4}
]
let album={country:'风屿群岛',places}
function checked(path,dir=false){
  const stat=lstatSync(path)
  if(stat.isSymbolicLink() || !(dir ? stat.isDirectory() : stat.isFile() && stat.nlink===1) ||
    realpathSync(path)!==resolve(path)) throw Error('Expected a direct local path without links')
  return path
}
const label=x=>typeof x==='string'&&x.length<=80&&x.trim()&&!/[<>\u0000-\u001f]/u.test(x)
if(local){
  if(root.startsWith(base+sep)||root===sep||base.startsWith(root))throw Error('Choose a separate library outside the project')
  checked(root+'Original',true)
  album=JSON.parse(readFileSync(checked(root+'gallery.json'),'utf8'))
  if(!label(album.country)||!Array.isArray(album.places)||!album.places.length)throw Error('Expected country and places')
  for(const place of album.places){
    const {name,title,date,lat,lng}=place
    if(!label(name)||!label(title)||!/^\d{4}-\d\d-\d\d$/.test(date)||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date||
       !Number.isFinite(lat)||Math.abs(lat)>85||!Number.isFinite(lng)||Math.abs(lng)>180||
       /[\\/:]/.test(name)||name.startsWith('.')||name.startsWith('@'))throw Error('Invalid place, date or coordinates')
    try{
      const dir=checked(root+'Original/'+name,true)
      place.files=readdirSync(dir,{withFileTypes:true}).filter(e=>e.isFile()&&!e.name.startsWith('.')&&/\.jpe?g$/i.test(e.name)).map(e=>e.name).sort()
    }catch{
      place.files=[]
      console.warn('Skipped unavailable folder',album.places.indexOf(place)+1)
    }
  }
  if(new Set(album.places.map(p=>p.name)).size!==album.places.length)throw Error('Repeated folder')
  for(const d of ['Web','Database','Import'])if(existsSync(root+d))throw Error('Use a fresh library. Existing files are never replaced.')
}else{
  if(existsSync(root))throw Error('Demo already exists. Run pnpm build and pnpm start, or use a fresh checkout.')
  mkdirSync(root,{mode:0o700})
}
// Defer all persistent output until the first image and its previews decode.
function createOutput(){
  for(const d of ['Web','Database','Import','Web/thumbnails','Web/large','Web/uhd']){
    mkdirSync(root+d,{mode:0o700})
  }
  if(!local)mkdirSync(root+'Original',{mode:0o700})
}
if(!local)createOutput()
const db = new DatabaseSync(local?':memory:':root+'Database/travel.db')
try {
  db.exec('PRAGMA foreign_keys=ON; BEGIN')
  const read = name => readFileSync(new URL('./drizzle/' + name, import.meta.url))
  for (const item of JSON.parse(read('migration-manifest.json')).migrations) {
    const sql = read(item.name + '/migration.sql')
    if (digest(sql) !== item.sha256) throw Error('Migration digest mismatch')
    db.exec(sql.toString())
  }
  const run = (sql,...args) => db.prepare(sql).run(...args)
  const origin=album.places[0], seen=new Set()
  let skipped=0, count=0, areas=0
  run("INSERT INTO countries(id,slug,name_en,name_zh,latitude,longitude) VALUES('isles','isles',?,?,?,?)",local?'': 'Windward Isles',album.country,origin.lat,origin.lng)
  run("INSERT INTO scan_runs(id,archive_root,root,mode,status,scanner_version,started_at,finished_at) VALUES('demo','local','Original','full','completed','local',?,?)",origin.date,origin.date)
  const captions=['黎明的灯塔','月光航线','顺风','日落之前','山色入湖','晚霞与木屋','星夜','晴岚']
  for(const [i,place] of album.places.entries()){
    const {name:zh,lat,lng,title,date}=place
    const en=local?'':place.en, key='area-'+(i+1), trip='trip-'+(i+1)
    let ready=false
    for(const [j,filename] of (local?place.files:[0,1,2,3]).entries()){
      const k=4*i+j, name=local?filename:'print-'+(k+1)+'.jpg'
      const path='Original/'+(local?zh+'/':'')+name
      let data,hash,id,w,h
      const previews=[]
      try{
        const dims=[1,4].includes(k)?[2800,4200]:[4200,2800]
        data=local ? readFileSync(checked(root+path)) : await sharp(landscape(k,...dims)).jpeg({quality:94}).toBuffer()
        hash=digest(data); id='media-'+hash
        if(seen.has(hash)){skipped++;continue}
        const info=await sharp(data).metadata()
        if(info.format!=='jpeg')throw Error('Expected JPEG')
        const rotated=info.orientation>=5 && info.orientation<=8
        w=rotated?info.height:info.width; h=rotated?info.width:info.height
        for (const [folder,size] of [['thumbnails',960],['large',2560],['uhd',3840]]){
          const buf=await sharp(data).rotate().resize({width:size,height:size,fit:'inside',withoutEnlargement:true}).jpeg({quality:90}).toBuffer()
          previews.push([root+'Web/'+folder+'/'+id+'.jpg',buf])
        }
      }catch(err){
        if(!local||err.code==='ENOSPC'||err.code==='EEXIST')throw err
        console.warn('Skipped unreadable image',i+1,j+1);skipped++;continue
      }
      if(local&&!count){
        createOutput()
        run("UPDATE countries SET latitude=?,longitude=? WHERE id='isles'",lat,lng)
      }
      if(!local)writeFileSync(root+path,data,{flag:'wx'})
      for(const [dest,buf] of previews)writeFileSync(dest,buf,{flag:'wx'})
      if(!ready){
        run("INSERT INTO trips(id,slug,title,start_date,end_date) VALUES(?,?,?,?,?)",trip,trip,title,date,date)
        run("INSERT INTO cities(id,country_id,slug,name_en,name_zh,latitude,longitude,sort_order) VALUES(?,'isles',?,?,?,?,?,?)",key,key,en,zh,lat,lng,i)
        run("INSERT INTO trip_cities(trip_id,city_id,seq) VALUES(?,?,1)",trip,key)
        run("INSERT INTO locations(id,city_id,slug,name_en,name_zh,latitude,longitude) VALUES(?,?,?,?,?,?,?)",key,key,key,en,zh,lat,lng)
        ready=true;areas++
      }
      const time=local?date:date+'T'+['06','10','14','18'][j]+':00:00'
      run("INSERT INTO media(id,kind,content_hash,original_path,original_name,title,trip_id,location_id,taken_at,width,height,aspect_ratio,orientation,preview_ready,sort_order) VALUES(?,'photo',?,?,?,?,?,?,?,?,?,?,?,1,?)",id,hash,path,name,local?zh+' · '+(j+1):captions[k],trip,key,time,w,h,w/h,w>h?'landscape':w<h?'portrait':'square',j)
      run("INSERT INTO media_files(id,media_id,original_path,kind,size_bytes,mtime_ms,status,observed_hash,first_seen_at,last_seen_at,first_seen_run_id,last_seen_run_id,hash_verified_at,metadata_verified_at,trip_id) VALUES(?,?,?,'photo',?,0,'indexed',?,?,?,'demo','demo',?,?,?)",id,id,path,data.length,hash,date,date,date,date,trip)
      seen.add(hash);count++
    }
  }
  if(!count)throw Error('未找到有效 JPEG。请检查地点目录和文件，补充照片后可直接重试。')
  if(db.prepare('PRAGMA foreign_key_check').all().length)throw Error('Invalid catalog')
  db.exec('COMMIT')
  if(local)await backup(db,root+'Database/travel.db')
  console.log('Areas:',areas,'photos:',count,'previews:',count*3,'skipped:',skipped)
} finally { db.close() }
