import fs from 'node:fs'
import vm from 'node:vm'
const read=p=>fs.readFileSync(p,'utf8')
const assets={}
for(let f of fs.readdirSync('ui')){
 const t=read('ui/'+f)
 if(f.endsWith('.js'))new vm.Script(t)
 assets[f==='index.html'?'/':'/'+f]=t
}
let shared=read('worker/data.js')
shared=shared.slice(0,shared.indexOf('// Only read'))+shared.slice(shared.indexOf('const ticker='),shared.indexOf('async function multiple'))
assets['/live.js']='const directLoad=(()=>{\n'+read('worker/base.js')+'\n'+shared+'\n'+read('worker/client-part.js')+'\n})();\n'+assets['/live.js']
new vm.Script(assets['/live.js'])
const out='const assets='+JSON.stringify(assets)+';\n'+['base','data','http'].map(f=>read('worker/'+f+'.js')).join('\n')
fs.mkdirSync('dist/server',{recursive:true})
fs.writeFileSync('dist/server/index.js',out)
// Local builds and tests do not require the production Site identifier.
if (fs.existsSync('.openai/hosting.json')) {
 fs.mkdirSync('dist/.openai',{recursive:true})
 fs.copyFileSync('.openai/hosting.json','dist/.openai/hosting.json')
}
const {default:site}=await import('./dist/server/index.js?'+Date.now())
for(const p of Object.keys(assets)){
 const r=await site.fetch(new Request('http://localhost'+p))
 if(r.status!==200||!await r.text())throw Error(p)
}
console.log('Built and verified',Object.keys(assets))
