'use strict'
const $=id=>document.getElementById(id),fmt=(v,d=2)=>v.toLocaleString('zh-CN',{minimumFractionDigits:d,maximumFractionDigits:d}),pct=x=>(x>0?'+':'')+fmt(x)+'%',yuan=x=>'¥'+fmt(x,0)
const icons={paper:'M3 6h16v14H3z M3 6l13-4v4 M21 11h-7v5h7z',market:'M3 3v18h18 M6 15l5-6 4 4 6-8',lab:'M9 3h6M10 3v6l-6 10q-1 2 2 2h12q3 0 2-2L14 9V3M8 14h8',plan:'M11 3a9 9 0 1 0 10 10H11ZM14 3v7h7a8 8 0 0 0-7-7Z',rules:'M12 5Q7 2 3 4v15q5-2 9 1 4-3 9-1V4q-4-2-9 1v15',gear:'M4 6h7m4 0h5M4 12h2m4 0h10M4 18h9m4 0h3M15 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M10 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0',db:'M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0v12a8 3 0 1 0 16 0V6M4 12a8 3 0 1 0 16 0',star:'m12 2 3 6.5 7 1-5.1 5 1.3 7L12 18l-6.2 3.5 1.3-7-5.1-5 7-1Z',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',close:'M5 5l14 14M19 5 5 19',arrow:'M4 12h16m-6-6 6 6-6 6',export:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',eye:'M2 12Q12-4 22 12 12 28 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',next:'m9 5 7 7-7 7'}
function icon(key,size=17,solid=false){return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" fill="${solid?'currentColor':'none'}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[key]}"/></svg>`}
function read(k,d){try{return JSON.parse(localStorage.getItem('qh1'+k))??d}catch{return d}}
function save(k,d){try{localStorage.setItem('qh1'+k,JSON.stringify(d))}catch{toast('浏览器禁用了本地存储，更改仅本次有效')}}
let toastId
function toast(t){$('toast').textContent=t;$('toast').style.display='block';clearTimeout(toastId);toastId=setTimeout(()=>$('toast').style.display='none',2700)}
const tabs={market:'市场观察',paper:'模拟盘',lab:'策略回测',plan:'仓位规划',rules:'策略与数据'}
let pref={...base,...read('pref',{})},stars=new Set(read('stars',[])),list=[],page='market',group='全部',signal='全部信号',q='',sort='',dir=-1,period=120
let snapshot=latest[0].date,old=false
const labels=['分批候选','暂时观察','估值偏高','风险偏高','待更新']
const badge=s=>`<span class="tag ${['yes','obs','hot','risk',''][labels.indexOf(s)]||''}"><i></i>${s}</span>`
const stats=arr=>`<div class="statrow">${arr.map(([k,v])=>`<div><small>${k}</small><b>${v}</b></div>`).join('')}</div>`
const btn=(name,fn,cls='')=>`<button class="${cls}" onclick="${fn}">${name}</button>`
const heading=(title,sub,control='')=>`<div class="row top"><div><h1>${title}</h1><p>${sub}</p></div>${control}</div>`
function modal(title,body){
 $('panel').innerHTML=`<div class="row" style="margin-bottom:16px"><h2>${title}</h2>${btn(icon('close'),"document.getElementById('panel').close()", 'icon')}</div>${body}`
 if(!$('panel').open)$('panel').showModal()
 $('panel').scrollTop=0
}
function source(o){return 'https://www.lixinger.com/equity/'+(o.etf||o.group==='宽基'||o.group==='红利'?'index':'company')+'/detail/'+(o.code.startsWith('002')?'sz':'sh')+'/'+o.code+'/'+Number(o.code)+'/fundamental/valuation/pe-ttm'}
const link=(name,url)=>`<a target="_blank" rel="noopener noreferrer" href="${url}">${name}</a>`
function download(name,text,type='text/csv'){
 let a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff',text],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2500)
}
const palette=['#087e69','#cf8b35','#6c74b2']
function chart(id,dates,lines,height=190,asPct=false){
 const el=$(id),w=Math.max(el.clientWidth,265),h=height,right=w-8,left=w<480?48:60,all=lines.flatMap(x=>x.v)
 let lo=Math.min(...all),hi=Math.max(...all),pad=(hi-lo||1)*.08
 lo-=pad;hi+=pad
 const x=i=>left+i/(dates.length-1)*(right-left),y=v=>10+(hi-v)/(hi-lo)*(h-40)
 const label=v=>asPct?fmt(v,1)+'%':fmt(v,hi>500?0:2)
 let svg=`<svg viewBox="0 0 ${w} ${h}"><defs><linearGradient id="fill${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#32ad87" stop-opacity=".25"/><stop offset="100%" stop-color="#36ba89" stop-opacity=".005"/></linearGradient></defs>`
 for(let j=0;j<4;j++){
   let v=lo+(hi-lo)*j/3
   svg+=`<path d="M${left} ${y(v)}H${right}" stroke="#e1eae6" stroke-dasharray="3 4"/><text x="0" y="${y(v)+4}" fill="#748682" font-size="11">${label(v)}</text>`
 }
 let ticks=Math.min(dates.length,w<480?3:6)
 for(let j=0;j<ticks;j++){
   let i=Math.round((dates.length-1)*j/(ticks-1))
   svg+=`<text x="${x(i)}" y="${h-5}" fill="#748682" font-size="11" text-anchor="${!j?'start':j===ticks-1?'end':'middle'}">${id==='pnl'?dates[i].slice(5):dates.length<200?dates[i].slice(5):dates[i].slice(0,7)}</text>`
 }
 lines.forEach(({v,c},k)=>{
   let d=v.map((z,i)=>(i?'L':'M')+x(i).toFixed(1)+' '+y(z).toFixed(1)).join(' ')
   if(!k&&lines.length===1)svg+=`<path d="${d} V${h-30} H${left}Z" fill="url(#fill${id})"/>`
   svg+=`<path d="${d}" stroke="${c||palette[k]}" stroke-width="${lines.length===1?2.1:1.55}" stroke-linejoin="round" fill="none"/><circle cx="${right}" cy="${y(v.at(-1))}" r="3.6" fill="${c||palette[k]}" stroke="white"/>`
 })
 el.innerHTML=svg+`<path class="cursor" stroke="#618c80" stroke-dasharray="3 3"/></svg><div hidden class="tip"></div>`
 let tip=el.lastChild,cur=el.querySelector('.cursor')
 el.onpointermove=e=>{
   let n=e.clientX-el.getBoundingClientRect().left,i=Math.max(0,Math.min(dates.length-1,Math.round((n-left)/(right-left)*(dates.length-1))))
   cur.setAttribute('d',`M${x(i)} 4V${h-30}`)
   tip.hidden=false;tip.innerHTML=dates[i]+lines.map(a=>'<br>'+a.name+'　'+(asPct?pct(a.v[i]):fmt(a.v[i]))).join('')
   tip.style.left=Math.max(0,Math.min(w-tip.offsetWidth,x(i)+12))+'px'
 }
 el.onpointerleave=()=>{tip.hidden=true;cur.setAttribute('d','')}
}
function spark(o){
 let v=o.series.slice(-60).map(r=>r[1]),lo=Math.min(...v),hi=Math.max(...v),c=v.at(-1)>=v[0]?'#cb7654':'#25967e'
 return `<svg width="86" height="29" viewBox="0 0 86 29"><polyline stroke="${c}" stroke-width="1.55" stroke-linejoin="round" fill="none" points="${v.map((a,i)=>i*1.44+','+(26-23*(a-lo)/(hi-lo||1)).toFixed(1)).join(' ')}"/></svg>`
}
function home(){
 const o=list.find(x=>x.code==='000300'),cnt=s=>list.filter(x=>x.status===s).length,n=cnt(labels[0])
 $('main').innerHTML=heading('市场观察','价格和估值分开更新，点击标的查看数据日期。','<div class="row">'+btn('导出清单','exportList()','desktop smallbtn')+btn('分享网站','shareSite()','smallbtn')+'</div>')+
 (old?'<div class="note warn">价格已超过 7 天，候选信号暂停。请在「策略与数据」中查看更新步骤。</div>':'')+`
 <div class="grid"><section class="box marketcard">
 <div class="row"><h2 class="ticker">沪深300 <small>000300</small></h2><div class="toggle" id="ranges"></div></div>
 <div class="ticker"><span class="num">${fmt(o.close)}</span><span id="move"></span></div>
 <div class="chart" id="hero"></div>
 <div class="chartfoot">${stats([['市盈率',fmt(o.pe)+' 倍'],['PE 历史分位',fmt(o.rank,1)+'%'],['市净率 · '+o.pbDate.slice(5),fmt(o.pb)+' 倍'],['股息率 · '+o.ref.slice(5),fmt(o.dy)+'%']])}</div>
 </section>
 <aside class="dark"><svg class="art" width="220" height="210" viewBox="0 0 220 210">${Array.from({length:21},(_,i)=>`<path d="M${20+i*5} -10 Q${195+i*2} ${19+i*2} ${137+i*4} ${67+i*5} T265 ${118+i*4}" fill="none" stroke="#a1d7a4" stroke-width=".8"/>`).join('')}</svg>
 <div class="light">${icon('eye',19)} 本月筛选</div>
 <div><h2>${old?'等待数据更新':n?n+' 个标的值得复核':'继续观察'}</h2><p>${old?'仅展示历史快照。':n?'候选已通过模型，请核实最新财报及分红可持续性。':'暂无标的同时满足估值、股息和风险条件。'}沪深300 的 PE 分位为 ${fmt(o.rank,1)}%，筛选门槛为 ≤ ${pref.pe}%。</p></div>
 ${stats([['分批候选',n],['估值偏高',cnt('估值偏高')],['风险偏高¹',list.filter(x=>x.flag).length]])}
 ${btn('查看筛选标准 ',"location.hash='rules'")}</aside></div>
 <section class="box board"><div class="boardtop">
 <div class="row loose" style="margin-bottom:15px"><div class="tabtitle"><h2>标的池</h2><small id="count"></small></div>
 <div class="row loose"><label class="search">${icon('search')}<input id="query" type="search" placeholder="搜索标的或代码" aria-label="搜索标的"></label>
 <select id="signal" class="smallbtn" aria-label="按信号筛选">${['全部信号',...labels].map(x=>'<option>'+x+'</option>').join('')}</select></div></div>
 <div class="row"><div class="tabs" id="groups"></div><small class="desktop">点击标的查看评分依据</small></div></div>
 <div class="scroll"><table><thead id="cols"></thead><tbody id="pool"></tbody></table></div>
 <div class="mut" style="padding:14px 22px">¹ 风险项独立计数，可能和估值偏高重叠。价格为当日收盘价或指数点位，曲线为未复权价格。</div></section>`
 $('query').value=q;$('query').oninput=e=>{q=e.target.value.trim();table()}
 $('signal').value=signal;$('signal').onchange=e=>{signal=e.target.value;table()}
 hero();table();controls()
}
function hero(){
 let o=list.find(x=>x.code==='000300'),r=o.series.slice(-period),p=100*(o.close/r[0][1]-1)
 $('ranges').innerHTML=[60,120,240].map((v,i)=>btn(['3个月','6个月','1年'][i],'period='+v+';hero()',period===v?'on':'')).join('')
 $('move').innerHTML=`<strong class="${p>=0?'pos':'neg'}">${pct(p)}</strong> <small>近 ${period} 日</small>`
 chart('hero',r.map(x=>x[0]),[{name:o.name,v:r.map(x=>x[1])}],window.innerWidth<600?155:180)
}
function filtered(){
 return list.filter(x=>(group==='全部'||x.group===group||group==='自选'&&stars.has(x.code))&&(signal==='全部信号'||(signal==='风险偏高'?x.flag:x.status===signal))&&(x.name+x.code+x.etf).toLowerCase().includes(q.toLowerCase())).sort((a,b)=>sort?dir*(a[sort]-b[sort]):0)
}
function table(){
 $('groups').innerHTML=['全部','自选','宽基','红利','银行','央企','科技','个股'].map(x=>btn((x==='自选'?icon('star',14):'')+x,`group='${x}';table()`,group===x?'on':'')).join('')
 const arr=filtered()
 $('count').textContent=arr.length+' / '+list.length
 $('cols').innerHTML='<tr>'+[['标的'],['收盘','close'],['近 60 日'],['PE','pe'],['PE 分位','rank'],['股息率','dy'],['240 日回撤','dd'],['评分','points'],['筛选结果'],['']].map(([n,k])=>'<th>'+(k?btn(n+(sort===k?(dir===1?' ↑':' ↓'):' ↕'),`dir=sort==='${k}'?-dir:-1;sort='${k}';table()`):n)+'</th>').join('')+'</tr>'
 $('pool').innerHTML=arr.map(o=>`<tr data-code="${o.code}" onclick="detail('${o.code}')"><td><div class="asset">${btn(icon('star',16,stars.has(o.code)),`event.stopPropagation();star('${o.code}')`,'star '+(stars.has(o.code)?'on':'')).replace('<button','<button aria-label="切换自选 '+o.name+'"')}<button class="nohead" style="text-align:left"><span><b>${o.name}${o.failed?" · 旧":""}</b><small>${o.code} · ${o.group}</small></span></button></div></td>
 <td>${fmt(o.close)}</td><td>${spark(o)}</td><td>${fmt(o.pe)}</td><td><div class="rank">${fmt(o.rank,1)}%<div class="bar"><i style="width:${o.rank}%;background:${o.rank>=pref.high?'#dc9475':o.rank<=pref.pe?'#26967d':'#bbac79'}"></i></div></div></td>
 <td>${fmt(o.dy)}%</td><td>${fmt(o.dd,1)}%</td><td><b class="score">${o.points}</b></td><td>${badge(o.status)}</td><td class="mut">${icon('next',14)}</td></tr>`).join('')||'<tr><td colspan="10"><div class="empty">没有符合条件的标的。点击星标加入自选，或换个条件。</div></td></tr>'
}
function star(code){stars.has(code)?stars.delete(code):stars.add(code);save('stars',[...stars]);if($('pool'))table()}
function exportList(){
 let rows=filtered()
 if(!rows.length)return toast('当前清单为空')
 download('青衡-'+snapshot+'.csv',['日期,标的,代码,分类,收盘,PE,PB,PE分位%,股息率%,年化波动%,最大回撤%,评分,筛选结果,风险偏高',...rows.map(o=>[o.date,o.name,o.code,o.group,o.close,o.pe,o.pb,o.rank,o.dy,o.vol.toFixed(2),o.dd.toFixed(2),o.points,o.status,o.flag?'是':'否'].join(','))].join('\r\n'))
}


const fields={amount:['本金（元）',1000,1e9,100],max:['权益仓位上限（%）',0,100],limit:['账户回撤容忍度（%）',1,50],batch:['建仓月数',1,24],benchmark:['防守资金假设年化（%）',0,10,.1],pe:['候选 PE 分位上限（%）',1,70],high:['偏高 PE 分位下限（%）',50,99],vol:['标的年化波动上限（%）',5,100],loss:['标的回撤幅度上限（%）',5,95]}
function field(k,v=pref[k]){let [label,min,max,step=1]=fields[k];return `<label>${label}<input type="number" required name="${k}" value="${v}" min="${min}" max="${max}" step="${step}"></label>`}
function settings(){
 modal('个人偏好',`<form id="setup" class="stack"><p>仅保存在此浏览器。防守回报是情景假设。</p>
 <h3>资金与风险</h3><div class="fields">${['amount','limit','max','batch','benchmark'].map(k=>field(k)).join('')}</div>
 <h3>标的筛选</h3><div class="fields">${['pe','high','vol','loss'].map(k=>field(k)).join('')}</div>
 <p class="mut">账户容忍度用于比较模拟结果，不能自动止损。修改筛选条件不改变历史回测。</p>
 <div class="row"><button type="button" onclick="defaults()">填入默认值</button><button class="primary">保存偏好</button></div></form>`)
 $('setup').onsubmit=e=>{
  e.preventDefault()
  const a=Object.fromEntries([...new FormData(e.target)].map(([k,v])=>[k,+v]))
  if(a.pe>=a.high){alert('候选分位必须小于偏高分位');return}
  pref=a;save('pref',a);lab.weight=a.max;$('panel').close();render();toast('已应用新参数')
 }
}
function defaults(){for(const k of Object.keys(fields))$('setup').elements[k].value=base[k]}
const lab={start:2015,end:2025,weight:pref.max,asset:1,cost:3,safe:'flat',view:0,metric:0}
const modes=['hold','dca','trend'],names=['一次建仓','分 12 期','均线择时']
let runs
function sel(k,label,opts){
 return `<label>${label}<select id="lab${k}" onchange="changeLab('${k}',this.value)">${opts.map(([v,t])=>`<option value="${v}" ${String(lab[k])===String(v)?'selected':''}>${t}</option>`).join('')}</select></label>`
}
function changeLab(k,v){
 lab[k]=k==='safe'?v:Number(v)
 if(lab.start>lab.end){if(k==='start')lab.end=lab.start;else lab.start=lab.end}
 backtest()
}
function backtest(){
 const years=Array.from({length:12},(_,i)=>[2015+i,i===11?'2026 至 12/16':2015+i])
 runs=modes.map(m=>simulate(historyData,lab.start,lab.end,lab.weight/100,m,lab.asset,lab.safe==='flat'?pref.benchmark:'bond',lab.cost/10000))
 let r=runs[lab.view],idx=lab.metric?2:1
 $('main').innerHTML=heading('策略回测','用相同的起始本金和权益目标，对比三种建仓方式。',btn(icon('export')+'导出每日净值','saveRun()','smallbtn'))+`
 <div class="grid"><section class="box stack"><div class="row loose"><h2>${lab.metric?'从高点回撤':'累计收益率'}</h2><div class="toggle">${['收益','回撤'].map((s,i)=>btn(s,'lab.metric='+i+';backtest()',i===lab.metric?'on':'')).join('')}</div></div>
 <div class="legend">${names.map((n,i)=>`<span><i style="background:${palette[i]}"></i>${n}</span>`).join('')}</div>
 <div id="compare" class="chart"></div><small>${r.path[0][0]} 至 ${r.path.at(-1)[0]}　·　已计模拟交易费，分红假设当日复投。</small></section>
 <aside class="box stack"><h2>模拟条件</h2><div class="fields">
 ${sel('asset','权益标的',[[1,'沪深300 ETF'],[2,'上证红利 ETF']])}${sel('safe','防守资金',[['flat',pref.benchmark+'% 固定假设'],['bond','5 年国债 ETF']])}
 ${sel('start','起始年份',years)}${sel('end','结束年份',years)}
 ${sel('weight','权益目标',[...new Set([0,5,10,15,20,25,30,40,50,60,80,100,pref.max])].sort((a,b)=>a-b).map(x=>[x,x+'%']))}${sel('cost','单边费用',[[0,'0'],[3,'万分之三'],[5,'万分之五'],[10,'千分之一']])}
 </div><p class="mut">初始本金 ${yuan(pref.amount)}。${lab.weight>pref.max?'所选目标超过个人仓位上限，仅作压力测试。':'调仓之间权重会随行情漂移。'}</p></aside></div>
 <div class="cardline">${runs.map((v,i)=>`<section tabindex="0" role="button" onkeydown="if(event.key==='Enter')this.click()" class="box click ${i===lab.view?'selected':''}" onclick="lab.view=${i};backtest()"><div class="row"><h3>${names[i]}</h3><span class="tag ${-v.dd*100>pref.limit?'hot':'yes'}">${-v.dd*100>pref.limit?'回撤超限':'样本内未超限'}</span></div>${stats([['年化收益',pct(v.cagr*100)],['最大回撤',pct(v.dd*100)]])}<small>期末 ${yuan(pref.amount*v.nav)}　·　调仓 ${v.trades} 次</small></section>`).join('')}</div>
 <div class="box stack"><div class="row loose"><h2>${names[lab.view]} · 逐年复盘</h2><small>选择上方卡片可切换</small></div>
 <p>${['首个交易日收盘买至目标仓位，每年初恢复权重。','第一年每月初把权益目标提高总目标的 1/12，随后每年初恢复权重。','每月首个交易日收盘执行。上月末含分红净值达到 200 日均线才持有权益，否则退回防守资产。信号不变时只在年初恢复权重。'][lab.view]}${r.fall.length?' 最大回撤区间为 '+r.fall.join(' 至 ')+'。':''}</p>
 <div class="scroll"><table><thead><tr><th>年份</th><th>当年收益</th><th>盈亏金额</th><th>期末资产</th></tr></thead><tbody>${annual(r)}</tbody></table></div>
 <p class="mut">样本固定为 2014 年初至 2026-12-16，2014 年用于均线预热。权益代码 510300 / 510880，国债代码 511010。固定收益情景按每年 242 个交易日折算。假设可交易零碎份额，不计个人税、最低佣金和滑点。历史不足整年的结果按实际日数年化。没有用今天的估值反推历史信号。</p></div>`
 chart('compare',r.path.map(x=>x[0]),runs.map((a,i)=>({name:names[i],v:a.path.map(x=>100*(x[idx]-(idx===1?1:0)))})),263,true)
}
function annual(r){let total=pref.amount;return r.years.map(([y,p])=>{let change=total*p;total+=change;return `<tr><td>${y}${y===2026?'（截至 12/16）':''}</td><td>${pct(100*p)}</td><td>${yuan(change)}</td><td>${yuan(total)}</td></tr>`}).join('')}
function saveRun(){download('策略对比.csv',['日期,'+names.join(','),...runs[0].path.map(([d],i)=>[d,...runs.map(x=>x.path[i][1].toFixed(7))].join(','))].join('\r\n'))}
let fall=40,safeFall=1
function planning(){
 $('main').innerHTML=heading('仓位规划','先核对可能损失的金额，再决定是否承受这笔风险。',btn(icon('gear')+'修改本金与上限','settings()'))+`
 <div class="grid"><section class="box stack"><h2>资金压力测试</h2>
 ${stats([['可投资本金',yuan(pref.amount)],['可接受回撤',pref.limit+'%'],['对应损失',yuan(pref.amount*pref.limit/100)]])}
 <label class="row">权益部分下跌 <input style="flex:1;accent-color:#14705e" type="range" min="0" max="80" value="${fall}" oninput="fall=+this.value;stress()"><b id="fall"></b></label>
 <label class="row">防守部分下跌 <input style="flex:1;accent-color:#14705e" type="range" min="0" max="20" step=".5" value="${safeFall}" oninput="safeFall=+this.value;stress()"><b id="safeFall"></b></label>
 <div id="result"></div></section>
 <div class="dark"><span class="light">${icon('plan')} 仓位边界</span><div><h2>${pref.max}% 权益上限</h2><p>按上限模拟，股票和股票 ETF 总计 ${yuan(pref.amount*pref.max/100)}，其余 ${yuan(pref.amount*(1-pref.max/100))} 作为防守资金。</p></div><p>R2 理财也可能亏损。请先确认赎回周期和应急资金，仓位上限不代表需要投入的金额。</p></div></div>
 <section class="box stack"><h2>不同仓位的损失对照</h2><div class="scroll"><table><thead><tr><th>权益占比</th><th>权益金额</th><th>分 ${pref.batch} 个月 / 每月</th><th>账户损失率</th><th>总损失</th></tr></thead><tbody id="stressRows"></tbody></table></div><p class="mut">按两类资产同时下跌、期间不调仓估算。分期金额只做等额拆分，不能保证控制最大回撤。</p></section>`
 stress()
}
function stress(){
 $('fall').textContent=fall+'%';$('safeFall').textContent=safeFall+'%'
 const loss=w=>(fall*w+safeFall*(100-w))/100,p=loss(pref.max)
 $('result').innerHTML=`<div class="note ${p>pref.limit?'warn':''}">在权益仓位上限下，预计损失 <b>${yuan(pref.amount*p/100)}（${fmt(p)}%）</b>，${p>pref.limit?'超出':'未超出'}设定的容忍度。此处只计算设定情景。</div>`
 $('stressRows').innerHTML=[...new Set([0,5,10,15,20,25,30,50,pref.max])].sort((a,b)=>a-b).map(w=>`<tr><td>${w}% ${w===pref.max?'· 上限':w>pref.max?'· 超仓':''}</td><td>${yuan(pref.amount*w/100)}</td><td>${yuan(pref.amount*w/100/pref.batch)}</td><td class="${loss(w)>pref.limit?'pos':''}">${fmt(loss(w))}%</td><td>${yuan(pref.amount*loss(w)/100)}</td></tr>`).join('')
}


function rules(){
 const refs=[
 ['相对估值','比较每个标的自己的市盈率分位。估值分 = 100 − PE 分位百分数。PB 仅供核对，银行与科技公司的 PB 不作横向排名。','MSCI 价值因子','https://www.msci.com/indexes/index/705973'],
 ['股息筛选','股息分 = min(100, 80 × 股息率 ÷ 组别门槛)。宽基 2.5%、红利与银行 4.5%、央企 4%、科技 2%、其他个股 4%。历史分红可能下调，本工具没有自动核验分红质量。','MSCI 高股息策略','https://www.msci.com/indexes/group/high-dividend-yield-indexes'],
 ['低波动','用最近 240 个日收益率的总体标准差乘 √242 年化，低波分 = max(0, 100 − 2 × 年化波动百分数)。另算同期收盘价从高点至低点的最大跌幅。','MSCI 最小波动研究','https://www.msci.com/indexes/group/minimum-volatility-indexes'],
 ['趋势跟踪','收盘价达到 200 日简单均线得 100 分，否则 30 分。仅作为趋势过滤。回测页单独用 ETF 含分红净值做月度择时。','Faber 战术资产配置','https://mebfaber.com/2017/12/13/episode-86-quantitative-approach-tactical-asset-allocation/'],
 ['分批建仓','规划页等额拆分，回测页模拟每月提高目标权重。分批减少了早期风险敞口，也可能在上涨时落后。','Investor.gov 定期投资','https://www.investor.gov/introduction-investing/investing-basics/glossary/dollar-cost-averaging']]
 $('main').innerHTML=heading('策略与数据','研究思路来自公开资料，评分权重、门槛和分类为本工具自定义。',btn(icon('gear')+'修改偏好','settings()'))+`
 <div class="grid"><section class="box stack"><h2>怎样读筛选结果</h2>
 <p>综合评分 = 45% 估值 + 25% 股息 + 20% 低波 + 10% 趋势，四舍五入后判定。分数不等于上涨概率。</p>
 ${[['估值偏高','PE 历史分位达到 '+pref.high+'% 时优先显示。只表示相对自身历史偏高。'],['风险偏高','年化波动超过 '+pref.vol+'%，或近 240 日回撤幅度超过 '+pref.loss+'%。'],['分批候选','PE 分位不高于 '+pref.pe+'%，通过股息、风险和均线条件，且得分至少 70。须人工复核盈利和现金流。个股净利为负或零、同比缺失或降幅超过 20% 也会拦截，并显示风险。'],['暂时观察','其他未通过全部条件的标的。价格或 PE 超过 7 天、股息率日期超过 35 天、个股财报缺失或超过 200 天时暂停候选。']].map(([s,t])=>`<div class="listrow row" style="justify-content:flex-start;gap:15px">${badge(s)}<p>${t}</p></div>`).join('')}</section>
 <aside class="box stack"><h2>本地数据</h2><p>沪深300 行情　${snapshot}<br>范围　${market.length} 个标的 · 同日收盘<br>历史回测　2014/01 至 2026/12</p><p class="mut">价格来自腾讯财经，使用未复权收盘价，除息、拆股与停牌可能影响趋势。指数行情和 PE 取中证指数，股息率优先读取中证 D/P1（总股本），不可用时标注参考日期。指数 PB 来自理杏仁基础快照。个股日线、PE 和财报来自东方财富，盘中行情及股息率来自腾讯。PE 分位按最近约 3 年正值样本计算，指数与个股口径不同。</p>
 <div class="tags">${btn('分享青衡','shareSite()','primary')}${btn('如何更新','updateHelp()')}</div><p class="mut">打开网页时自动更新，缓存约 5 分钟。回测为固定样本。</p></aside></div>
 <section class="box stack"><h2>策略资料库</h2>${refs.map(([n,t,k,u])=>`<div class="listrow"><div class="row loose"><h3>${n}</h3>${link(k,u)}</div><p>${t}</p></div>`).join('')}
 <details><summary>行情与分红参考</summary><p>${link('中证指数','https://www.csindex.com.cn/')}　${['510300','510880','511010'].map(c=>link(c+' 分红','https://basic.10jqka.com.cn/'+c+'/bonus.html')).join('　')}</p><p>${market.map(x=>link(x.name,source(x))).join('　')}</p></details>
 <p class="mut">以上链接仅提供研究背景。网站没有复刻机构指数，评分也没有经过历史估值序列回测。标的池由人工选取，存在选择偏差。</p></section>`
}
function render(){
 page=Object.hasOwn(tabs,location.hash.slice(1))?location.hash.slice(1):'market'
 list=currentRows.map(o=>evaluate(o));snapshot=list[0].date;old=age(snapshot)>7
 $('nav').innerHTML=Object.entries(tabs).map(([k,v])=>`<a class="${page===k?'on':''}" href="#${k}">${icon(k,18)}${v}</a>`).join('')
 $('stamp').innerHTML=icon('db',15)+' 快照 '+snapshot
 $('settings').innerHTML=icon('gear',18);$('settings').onclick=settings
 ;({market:home,paper:paperPage,lab:backtest,plan:planning,rules})[page]();stamp()
}
window.onhashchange=()=>{$('panel').close();render();window.scrollTo(0,0)}
$('panel').onclick=e=>{if(e.target===$('panel')){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close()}}
let resize
window.onresize=()=>{clearTimeout(resize);resize=setTimeout(()=>{if(page==='market')hero();if(page==='lab')backtest()},150)}
