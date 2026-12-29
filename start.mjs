import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { realpathSync, statSync } from 'node:fs'
import { spawn } from 'node:child_process'

const root=realpathSync(resolve(process.argv[2]||'.demo'))
const db=resolve(root,'Database/travel.db')
if(!statSync(db).isFile()||realpathSync(db)!==db)throw Error('Expected a local gallery database')
const next=createRequire(import.meta.url).resolve('next/dist/bin/next')
const child=spawn(process.execPath,[next,'start','-H','127.0.0.1','-p','3400'],{
  stdio:'inherit',env:{...process.env,NEXT_TELEMETRY_DISABLED:'1',DB_FILE_NAME:db,ARCHIVE_ROOT:root,JOURNEY_PRIVATE:'1'}
})
child.on('exit',code=>{process.exitCode=code??1})
for (const s of ['SIGINT','SIGTERM'])process.once(s,()=>child.kill(s))
