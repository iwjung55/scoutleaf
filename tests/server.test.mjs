import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { request } from 'node:http'
import { mkdtemp, mkdir, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { preview, settings } from '../tools/serve.mjs'

test('network sharing requires --lan and a private address', () => {
  const addresses = () => ({wifi:[
    {family:'IPv4', internal:true, address:'127.0.0.1'},
    {family:'IPv4', internal:false, address:'192.0.2.4'},
    {family:'IPv4', internal:false, address:'192.168.1.9'}
  ]})
  assert.deepEqual(settings([], addresses), {host:'127.0.0.1',port:4173})
  assert.deepEqual(settings(['--lan','--port','8020'], addresses), {host:'192.168.1.9',port:8020})
  assert.throws(() => settings(['--lan'], () => ({})), /private IPv4/)
  for (const args of [['--host','0.0.0.0'], ['--port','0'], ['--port','65536'], ['--port','3.1']]) {
    assert.throws(() => settings(args))
  }
})

test('preview only serves published files and accepts no uploads', async t => {
  const root = await mkdtemp(join(tmpdir(),'scoutleaf-preview-'))
  t.after(() => rm(root,{recursive:true,force:true}))
  for (const dir of ['assets','archive','offline']) await mkdir(join(root,dir))
  for (const path of ['index.html','assets/card.jpg','archive/pilot.html','offline/Scoutleaf.html',
    'sw.js','manifest.webmanifest','private.txt','assets/extra.jpg','archive/private.html']) {
    await writeFile(join(root,path),path)
  }
  if (process.platform !== 'win32') await symlink(join(root,'private.txt'),join(root,'icon.svg'))
  const server = preview(root)
  server.listen(0,'127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise(resolve => server.close(resolve)))
  const get = (path,method='GET') => new Promise((resolve,reject) => {
    request({host:'127.0.0.1',port:server.address().port,path,method,agent:false}, response => {
      let text = ''
      response.on('data',chunk => {text += chunk})
      response.on('end',() => resolve({text,code:response.statusCode,headers:response.headers}))
    }).on('error', reject).end()
  })
  assert.equal((await get('/')).text, 'index.html')
  assert.equal((await get('/index.html?v=3')).text, 'index.html')
  assert.equal((await get('/assets/card.jpg')).headers['content-type'], 'image/jpeg')
  assert.equal((await get('/manifest.webmanifest')).headers['content-type'], 'application/manifest+json')
  assert.match((await get('/sw.js')).headers['content-type'], /javascript/)
  assert.equal((await get('/archive/pilot.html')).code, 200)
  const head = await get('/offline/Scoutleaf.html','HEAD')
  assert.equal(head.code,200)
  assert.equal(head.text,'')
  assert.equal(Number(head.headers['content-length']),'offline/Scoutleaf.html'.length)
  for (const path of ['/private.txt','/assets/extra.jpg','/archive/private.html','/assets/',
    '/icon.svg','/archive/../index.html','/src/app.js','/assets/trap.webp']) {
    assert.equal((await get(path)).code,404,path)
  }
  assert.equal((await get('/index.html','POST')).code,405)
  assert.equal((await get('/index.html')).text, 'index.html')
})
