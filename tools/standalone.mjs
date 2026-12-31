// The shipped offline page never needs a web server, a CDN or a fetch from file://.
import {readFileSync,writeFileSync} from 'node:fs'
const read=file=>readFileSync('dist'+file,'utf8')
const inline=path=>{
  const type=path.endsWith('.svg')?'image/svg+xml':path.endsWith('.woff2')?'font/woff2':'image/png'
  return 'data:'+type+';base64,'+readFileSync('dist'+path).toString('base64')
}
let html=read('/index.html')
 .replace(/<link rel="preload".*?>/g,'')
 .replace(/<script [^>]+src="([^"]+)"><\/script>/,(_,file)=>'<script type="module">'+read(file).replaceAll('</script','<\\/script')+'</script>')
 .replace(/<link rel="stylesheet" [^>]*href="([^"]+)">/,(_,file)=>'<style>'+read(file)+'</style>')
 .replace(/\/art\/[\w-]+\.png|\/fist\.svg|\/assets\/[\w-]+\.woff2/g,inline)
const licenses=['three','@fontsource-variable/inter-tight'].map(dir=>readFileSync('node_modules/'+dir+'/LICENSE','utf8')).join('\n')
html+='\n<!--\n'+licenses.replaceAll('--','—')+'\n-->'
writeFileSync('Raipur Rumble.html',html)
console.log('Created Raipur Rumble.html ('+(html.length/1048576).toFixed(1)+' MiB)')
