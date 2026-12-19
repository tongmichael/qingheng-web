const Buffer={from:x=>new Uint8Array(x)}
async function fetchURL(url,encoding='utf-8'){
 const r=await fetch(url,{signal:AbortSignal.timeout(7500),redirect:'follow'})
 if(!r.ok)throw Error('upstream '+r.status)
 const bytes=await r.arrayBuffer()
 if(encoding!=='raw')return new TextDecoder(encoding).decode(bytes)
 const b=new Uint8Array(bytes),d=new DataView(bytes)
 return {length:b.length,readUInt16LE:i=>d.getUint16(i,true),readUInt32LE:i=>d.getUint32(i,true),readDoubleLE:i=>d.getFloat64(i,true),
 toString:(enc,i,j)=>new TextDecoder(enc==='utf16le'?'utf-16le':'windows-1252').decode(b.subarray(i,j)),
 indexOf:(arr,i=0)=>b.findIndex((v,k)=>k>=i&&v===arr[0]&&arr.every((z,n)=>b[k+n]===z))}
}
function summary(x){
 if(x.error)return x
 return {...x,series:x.series.slice(-241),pes:x.pes.filter((t,i,a)=>i%6===0||i===a.length-1).map(([d,y])=>[d,y==null?null:+y.toFixed(3)]),reports:x.reports?.slice(0,10)}
}
let active=0
const cache=new Map()
async function serve(key,loader){
 const saved=cache.get(key)
 if(saved&&Date.now()-saved.at<300000)return saved.body
 if(active>6)throw Error('busy')
 active++
 try{
  let payload=await loader(),body=JSON.stringify(payload)
  if(cache.size>=40)cache.delete(cache.keys().next().value)
  if(!payload.rows||payload.rows.some(x=>!x.error))cache.set(key,{at:Date.now(),body})
  return body
 }finally{active--}
}
function response(body,type,status=200){
 return new Response(body,{status,headers:{'Content-Type':type+'; charset=utf-8','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cache-Control':type==='application/json'?'private, max-age=30':'no-cache'}})
}
export default {
 async fetch(req){
 const u=new URL(req.url),p=u.pathname
 if(req.method!=='GET'&&req.method!=='HEAD')return response('Method not allowed','text/plain',405)
 if(Object.hasOwn(assets,p))return response(assets[p],p.endsWith('.js')?'application/javascript':p.endsWith('.css')?'text/css':'text/html')
 try{
 if(p==='/api/pool'){
   let body=await serve('pool',async()=>{
    const [rows,qs]=await Promise.all([multiple(pool),quotes(funds.map(x=>'sh'+x)).catch(()=>({}))])
    return {rows:rows.map(summary),funds:funds.filter(c=>qs['sh'+c]).map(code=>({...qs['sh'+code],code})),at:Date.now()}
   })
   return response(body,'application/json')
 }
 if(p==='/api/stock'){
   const code=u.searchParams.get('code')
   if(!stockRE.test(code||''))return response('{}','application/json',400)
   const body=await serve(code,async()=>{
    const q=await quotes([ticker(code)]).catch(()=>({}))
    return summary(await getStock(code,q[ticker(code)]))
   })
   return response(body,'application/json')
 }
 }catch{return response('{"error":"公开数据暂不可用"}','application/json',503)}
 return response('Not found','text/plain',404)
 }
}
