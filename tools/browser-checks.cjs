const { spawnSync }=require('node:child_process')
for (const engine of ['chromium','webkit']) {
  for(const file of ['lens','review','capture','return','practice','demo','records','framing','compact','backup','field','tabs','offline']) {
    if (file==='records'&&engine==='webkit') continue
    const proc=spawnSync(process.execPath,[`tests/${file}.browser.cjs`],{
      stdio:'inherit',env:{...process.env,BROWSER:engine,
        BROWSER_PATH:process.env[engine.toUpperCase()+'_PATH']||''}
    })
    if (proc.status!==0) process.exit(proc.status||1)
  }
}
