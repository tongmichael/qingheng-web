'use strict'
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length
function risk(values){
  let high=values[0],dd=0
  for(const x of values){high=Math.max(high,x);dd=Math.min(dd,x/high-1)}
  const r=values.slice(1).map((v,i)=>v/values[i]-1),mu=mean(r)
  return {dd:dd*100,vol:Math.sqrt(mean(r.map(x=>(x-mu)**2))*242)*100}
}
const base={amount:400000,max:15,limit:15,batch:6,pe:25,high:80,vol:25,loss:30,benchmark:1.5}
function score(x,s,old=false){
 const v=x.series.map(r=>r[1]),{dd,vol}=risk(v.slice(-241)),ma=mean(v.slice(-200)),trend=100*(x.close/ma-1)
 const required=({宽基:2.5,红利:4.5,银行:4.5,央企:4,科技:2,个股:4})[x.group]
 const factors=[100-x.rank,Math.min(100,x.dy/required*80),Math.max(0,100-2*vol),trend>=0?100:30]
 const points=Math.round(factors.reduce((a,b,i)=>a+b*[.45,.25,.2,.1][i],0))
 const checks=[
 ['PE 分位 ≤ '+s.pe+'%',x.rank<=s.pe],
 ['股息率 ≥ '+required+'%',x.dy>=required],
 ['年化波动 ≤ '+s.vol+'%',vol<=s.vol],
 ['最大回撤幅度 ≤ '+s.loss+'%',-dd<=s.loss],
 ['收盘不低于 200 日均线',trend>=0],
 ['综合评分 ≥ 70',points>=70]]
 const flag=vol>s.vol||-dd>s.loss
 const status=x.rank>=s.high?'估值偏高':flag?'风险偏高':checks.every(t=>t[1])?(old?'待更新':'分批候选'):'暂时观察'
 return {...x,dd,vol,ma,trend,factors,points,checks,flag,status,required}
}

// 按月末已知信号在下一交易日收盘调仓。交易成本按单边成交额扣减。
function simulate(data,start,end,weight,mode,asset,defensive,cost){
 let idx=data.findIndex(x=>+x[0].slice(0,4)===start)
 if(idx<201||end<start||end>+data.at(-1)[0].slice(0,4))throw Error('日期范围不足')
 const eq=data.map(x=>x[asset])
 let levels=[1]
 for(let j=1;j<eq.length;j++)levels.push(levels[j-1]*eq[j])
 let cash=1,a=0,trades=0,peak=1,deep=0,peakDay=data[idx-1][0],fall=[],year=0,prior=1,years=[],path=[[peakDay,1,0]],months=0
 for(let i=idx;i<data.length;i++){
  let [day,,,bond]=data[i],y=+day.slice(0,4)
  if(y>end)break
  if(y!==year){prior=a+cash;year=y;years.push([y,0])}
  a*=eq[i]
  cash*=defensive==='bond'?bond:(1+defensive/100)**(1/242)
  if(day.slice(0,7)!==data[i-1][0].slice(0,7)){
   let t=null
   if(mode==='trend'){
     const target=levels[i-1]>=mean(levels.slice(i-200,i))?weight:0
     if((a>0)!==(target>0)||months%12===0)t=target
   }else if(mode==='dca'&&months<12)t=weight*(months+1)/12
   else if(months%12===0)t=weight
   if(t!==null){
     const delta=Math.min((a+cash)*t-a,cash/(1+cost))
     if(Math.abs(delta)>1e-9){a+=delta;cash-=delta+Math.abs(delta)*cost;trades++}
   }
   months++
  }
  const n=a+cash
  if(n>peak){peak=n;peakDay=day}
  if(n/peak-1<deep){deep=n/peak-1;fall=[peakDay,day]}
  path.push([day,n,n/peak-1]);years.at(-1)[1]=n/prior-1
 }
 let span=(Date.parse(path.at(-1)[0])-Date.parse(path[0][0]))/31557600000
 const nav=path.at(-1)[1]
 return {nav,cagr:nav**(1/span)-1,dd:deep,fall,trades,path,years}
}
