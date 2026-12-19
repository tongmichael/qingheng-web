import http from 'node:http'
import site from './dist/server/index.js'
const port=18832
http.createServer(async(q,r)=>{
 const response=await site.fetch(new Request('http://127.0.0.1:'+port+q.url,{method:q.method}))
 r.writeHead(response.status,Object.fromEntries(response.headers))
 r.end(Buffer.from(await response.arrayBuffer()))
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port+'/'))
