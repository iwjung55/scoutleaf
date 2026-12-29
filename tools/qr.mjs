import QRCode from './vendor/QRCode/index.js'
import level from './vendor/QRCode/QRErrorCorrectLevel.js'

// The code contains only the preview address. Keep all four blank margins.
export function terminalCode(url){
 const qr=new QRCode(-1, level.M)
 qr.addData(url)
 qr.make()
 const n=qr.getModuleCount()
 const dot=(x,y)=>x>=0&&y>=0&&x<n&&y<n&&qr.isDark(y,x)
 const lines=[]
 for(let y=-4;y<n+4;y+=2){
  let line='\u001b[30;107m'
  for(let x=-4;x<n+4;x++)line+=' ▀▄█'[Number(dot(x,y))+2*Number(dot(x,y+1))]
  lines.push(line+'\u001b[0m')
 }
 return lines.join('\n')
}
