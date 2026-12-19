const stockRE=/^(?:60[0135]|68[89]|00[0123]|30[01]|920)\d{3}$/
function today(){return new Date(Date.now()+28800000).toISOString().slice(0,10)}
function iso(d){return String(d).replace(/^(\d{4})(\d\d)(\d\d).*$/,'$1-$2-$3')}
function number(x){return x==null||x===''||!Number.isFinite(+x)?null:+x}
function clean(v){return String(v||'').replace(/[^\u3400-\u9fff0-9A-Za-z .·ⅡⅢ*()-]/g,'').slice(0,40)}
async function em(code,reportName,sortColumns,pageSize){
 const qs=new URLSearchParams({reportName,columns:'ALL',filter:'(SECURITY_CODE="'+code+'")',pageNumber:1,pageSize,sortTypes:-1,sortColumns,source:'WEB',client:'WEB'})
 let r=JSON.parse(await fetchURL('https://datacenter-web.eastmoney.com/api/data/v1/get?'+qs)).result?.data
 if(!r?.length||r.some(x=>x.SECURITY_CODE!==code))throw Error('无匹配财务数据')
 return r
}
async function quotes(tickers){
 let text=await fetchURL('https://qt.gtimg.cn/q='+tickers.join(','),'gbk'),obj={}
 for(const m of text.matchAll(/v_((?:sh|sz|bj)\d{6})="([^"]+)"/g)){
  let a=m[2].split('~')
  if(+a[3]>0&&/^\d{14}$/.test(a[30])&&a[2]===m[1].slice(2))obj[m[1]]={date:iso(a[30]),time:a[30].slice(8,10)+':'+a[30].slice(10,12),name:clean(a[1]),close:+a[3],change:number(a[32]),top:number(a[33]),bottom:number(a[34]),turn:number(a[38]),cap:number(a[45]),dy:number(a[64]),pb:number(a[46]),pe:number(a[39]),open:number(a[5])}
 }
 return obj
}
function distribution(history,value){
 let a=history.map(x=>x[1]).filter(x=>x>0&&Number.isFinite(x)).sort((a,b)=>a-b)
 if(a.length<120||!(value>0))return {rank:null,p20:null,p50:null,p80:null,days:a.length}
 let q=v=>a[Math.floor((a.length-1)*v)]
 return {rank:a.filter(x=>x<=value).length*100/a.length,p20:q(.2),p50:q(.5),p80:q(.8),days:a.length}
}
function valid(ds){
 if(ds.length<241||ds.some(([d,v],i)=>!/^\d{4}-\d\d-\d\d$/.test(d)||!(v>0)||!Number.isFinite(v)||i&&d<=ds[i-1][0]))throw Error('有效日线不足 241 条或日期错位')
}
function applyQuote(series,q){
 if(!q||q.date<series.at(-1)[0])return
 let row=[q.date,q.close]
 if(q.date===series.at(-1)[0])series[series.length-1]=row
 else series.push(row)
}
// Only read the known compact CSI BIFF8 layout. Reject a changed format.
async function dividend(code){
 const b=await fetchURL('https://oss-ch.csindex.com.cn/static/html/csindex/public/uploads/file/autofile/indicator/'+code+'indicator.xls','raw')
 if(b.length>100000||b.readUInt32LE(0)!==0xe011cfd0)throw Error('unexpected format')
 const start=b.indexOf(Buffer.from([7,99,112,101,227,78,1,120]))
 for(let i=Math.max(0,start-100);i<start&&start>0;i++){
  if(b.readUInt16LE(i)!==252||b.readUInt32LE(i+8)<12)continue
  let j=i+12,fields=[]
  for(let k=0;k<12;k++){
   let n=b.readUInt16LE(j),u=b[j+2]
   if(u>1||n>128)throw Error('unsupported layout')
   j+=3;fields.push(b.toString(u?'utf16le':'latin1',j,j+n*(u+1)));j+=n*(u+1)
  }
  if(!fields[8].includes('D/P1')||fields[11]!==code||!/^\d{8}$/.test(fields[10]))throw Error('invalid header')
  let at=b.indexOf(Buffer.from([253,0,10,0,1,0,0,0]),j)
  if(at<0||b.readUInt32LE(at+10)!==10||b.readUInt32LE(at+24)!==11)throw Error('invalid row')
  at+=6*14+2*18
  if(b.readUInt16LE(at)!==515||b.readUInt16LE(at+4)!==1||b.readUInt16LE(at+6)!==8)throw Error('missing yield')
  let dy=b.readDoubleLE(at+10)
  if(!(dy>0&&dy<30))throw Error('invalid yield')
  return {dy,ref:iso(fields[10])}
 }
 throw Error('missing sheet')
}
async function getIndex(o,q){
 const until=today().replaceAll('-',''),since=(+until.slice(0,4)-3)+until.slice(4)
 let ds=JSON.parse(await fetchURL('https://www.csindex.com.cn/csindex-home/perf/index-perf?indexCode='+o.code+'&startDate='+since+'&endDate='+until)).data
 if(!Array.isArray(ds)||ds.some(v=>v.indexCode!==o.code))throw Error('指数不匹配')
 ds.sort((a,b)=>String(a.tradeDate).localeCompare(String(b.tradeDate)))
 let series=ds.map(x=>[iso(x.tradeDate),+x.close]),pes=ds.map(x=>[iso(x.tradeDate),number(x.peg)])
 valid(series)
 const pe=pes.at(-1)[1],peDate=pes.at(-1)[0]
 applyQuote(series,q)
 const [date,close]=series.at(-1)

 const income=await dividend(o.code).catch(()=>null)
 return {...o,date,close,pe,peDate,pbDate:o.pbDate,ref:o.ref,...(income?.ref>=o.date?income:{}),series,pes,...distribution(pes,pe),quote:q||null,live:true}
}
const ticker=c=>(c.startsWith('6')?'sh':c.startsWith('92')?'bj':'sz')+c
async function getStock(code,q){
 if(!stockRE.test(code))throw Error('请输入沪深 A 股或 920 开头的北交所股票代码')
 let [a,f,k]=await Promise.all([
  em(code,'RPT_VALUEANALYSIS_DET','TRADE_DATE',750).catch(()=>[]),
  em(code,'RPT_LICO_FN_CPD','REPORTDATE',14).catch(()=>[]),
  fetchURL('https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param='+ticker(code)+',day,,,600,').then(t=>JSON.parse(t).data[ticker(code)].day).catch(()=>[])
 ])
 if(!a.length&&!q)throw Error('代码无效或行情服务暂不可用')
 a.reverse()
 let series=a.map(x=>[x.TRADE_DATE.slice(0,10),+x.CLOSE_PRICE]).filter(x=>x[1]>0)
 if(series.length<241||k.length&&k.at(-1)[0]>(series.at(-1)?.[0]||''))series=k.map(x=>[x[0],+x[2]])
 let pes=a.map(x=>[x.TRADE_DATE.slice(0,10),number(x.PE_TTM)])
 const v=a.at(-1),o=pool.find(x=>x.code===code),date0=v?.TRADE_DATE.slice(0,10)
 if(q&&date0&&q.date<date0)q=null
 applyQuote(series,q)
 if(!series.length)throw Error('无有效日线')
 if(series.length>=241)valid(series)
 let [date,close]=series.at(-1)

 const pe=q?.date>date0?q.pe:number(v?.PE_TTM)??q?.pe??null
 const sector=clean(v?.BOARD_NAME||f[0]?.BOARD_NAME),group=o?.group||(/银行/.test(sector)?'银行':'个股')
 let reports=f.filter(r=>/^\d{4}-\d\d-\d\d/.test(r.REPORTDATE)).map(r=>({date:r.REPORTDATE.slice(0,10),notice:(r.NOTICE_DATE||'').slice(0,10).replace(/[^\d-]/g,''),revenue:number(r.TOTAL_OPERATE_INCOME),profit:number(r.PARENT_NETPROFIT),roe:number(r.WEIGHTAVG_ROE),growth:number(r.SJLTZ),sales:number(r.YSTZ),cash:number(r.MGJYXJJE),eps:number(r.BASIC_EPS),margin:number(r.XSMLL)}))
 return {code,group,name:clean(v?.SECURITY_NAME_ABBR||f[0]?.SECURITY_NAME_ABBR||q?.name)||code,sector,etf:'',date,close,series,pe,pb:q?.pb??number(v?.PB_MRQ),dy:q?.dy??null,pes,peDate:(q?.date>date0||!date0)?q?.date:date0,ref:q?.date||date0,quote:q||null,reports,...distribution(pes,pe),live:true}
}
async function multiple(items){
 const qt=await quotes(items.map(o=>o.code.startsWith('000')&&['宽基','红利'].includes(o.group)?'sh'+o.code:ticker(o.code))).catch(()=>({}))
 let result=[],i=0
 async function work(){
  while(i<items.length){
   let j=i++,o=items[j],idx=['宽基','红利'].includes(o.group)
   try{
    let row=idx?await getIndex(o,qt['sh'+o.code]):await getStock(o.code,qt[ticker(o.code)])
    result[j]=row

   }catch(e){result[j]={code:o.code,error:true}}
  }
 }
 await Promise.all(Array.from({length:3},work))
 return result
}
