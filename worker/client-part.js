async function fetchURL(url,encoding='utf-8'){
 const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(11000)})
 if(!r.ok)throw Error('unavailable')
 return new TextDecoder(encoding).decode(await r.arrayBuffer())
}
async function tryDirect(path,existing){
 if(path.startsWith('/api/stock?')){
  const c=new URL(path,location.origin).searchParams.get('code')
  if(!stockRE.test(c))throw Error('code')
  let q=await quotes([ticker(c)]).catch(()=>({})),x=await getStock(c,q[ticker(c)])
  return x
 }
 let qt=await quotes([...pool.map(x=>idxRow(x)?'sh'+x.code:ticker(x.code)),...funds.map(c=>'sh'+c)]).catch(()=>({}))
 let rows=[],i=0
 async function readOne(){
  while(i<pool.length){
   let j=i++,o=pool[j],q=qt[idxRow(o)?'sh'+o.code:ticker(o.code)]
   try{
    const prev=existing?.rows?.find(x=>x.code===o.code)
    if(sufficient(prev)){rows[j]=prev;continue}
    if(!idxRow(o)){
      rows[j]=await getStock(o.code,q)
    }else{
      const orig=latest.find(x=>x.code===o.code)
      if(!q||q.date<orig.date)throw Error('old')
      let series=orig.series.slice()
      if(q.date>orig.date){
       const id='sh'+o.code
       let day=JSON.parse(await fetchURL('https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param='+id+',day,,,300,')).data[id].day
       series=day.map(x=>[x[0],+x[2]])
       valid(series)
      }
      applyQuote(series,q)
      rows[j]={...orig,series,date:q.date,close:q.close,quote:q,quoteOnly:true}
    }
   }catch{rows[j]={code:o.code,error:true}}
  }
 }
 await Promise.all([readOne(),readOne(),readOne()])
 let updated=funds.filter(c=>qt['sh'+c]).map(code=>({...qt['sh'+code],code}))
 return {at:Date.now(),rows,funds:updated.length?updated:existing?.funds||[],direct:true}
}
return tryDirect
