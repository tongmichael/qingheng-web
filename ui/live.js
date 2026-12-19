'use strict'
const online=location.protocol==='https:'||location.protocol==='http:'
let currentRows=latest.slice(),waiting=false,busy=false,statusText=online?'准备同步':'离线快照',lastCode='',detailTab=0
const age=date=>date?Math.max(0,(Date.now()-Date.parse(date))/86400000):Infinity
const idxRow=o=>['宽基','红利'].includes(o.group)
const val=(v,d=2,s='')=>Number.isFinite(v)?fmt(v,d)+s:'—'
function evaluate(o){
 let stale=o.failed||age(o.date)>7||age(o.peDate)>7||age(o.ref)>35||!idxRow(o)&&age(o.reports?.[0]?.date)>200
 let v=score(o,pref,stale),issues=[]
 if(o.quoteOnly&&o.date!==o.peDate)issues.push('指数仅更新报价，估值见日期');if(o.failed)issues.push('行情拉取失败，仅显示保存的数据')
 if(age(o.date)>7||age(o.peDate)>7)issues.push('行情或 PE 已超过 7 天')
 if(age(o.ref)>35)issues.push('估值参考超过 35 天')
 if(!idxRow(o)&&age(o.reports?.[0]?.date)>200)issues.push('财报缺失或超过 200 天')
 if(!idxRow(o)&&(!o.reports?.[0]?.profit||o.reports[0].profit<=0||o.reports[0].growth==null||o.reports[0].growth< -20))issues.push('本期亏损、同比缺失或利润下降超过 20%')
 if(!idxRow(o)&&!o.quote)issues.push('即时行情不可用')
 if(issues.length&&v.status==='分批候选')v.status='待更新'
 if(issues.some(t=>t.startsWith('本期'))&&v.status!=='估值偏高')v.status='风险偏高',v.flag=true
 return {...v,issues}
}
function sufficient(o){return !!(o?.series?.length>=241&&o.pe>0&&o.rank!=null&&o.dy!=null&&o.pb>0&&o.date&&o.pes?.length)}
function stamp(){
 $('stamp').innerHTML=icon('db',15)+`<span>${online?'行情':'离线'} ${snapshot}</span>`
 let x=$('sync')
 if(x)x.textContent=statusText
}
function controls(){
 const div=document.createElement('section');div.className='livebar'
 div.innerHTML=`<div class="row loose"><form id="findone" class="row"><label class="search">${icon('search')}<input inputmode="numeric" autocomplete="off" placeholder="输入 6 位 A 股代码" required pattern="[0-9]{6}" maxlength="6" id="single" aria-label="单股代码"></label><button class="primary smallbtn">单股研究</button></form>
 <div class="row loose"><small id="sync"></small>${btn(online?'刷新行情':'启用在线查询',online?'refreshAll(true)':'updateHelp()','smallbtn')}</div></div>`
 $('main').querySelector('.top').after(div)
 $('single').value=lastCode
 $('findone').onsubmit=e=>{e.preventDefault();oneStock($('single').value)}
 stamp()
}
async function serviceJSON(path,timeout=65000){
 const r=await fetch(path,{cache:'no-store',signal:AbortSignal.timeout(timeout)})
 const v=await r.json()
 if(!r.ok||v.error)throw Error(v.error||'暂无数据')
 return v
}
async function getJSON(path,timeout=65000){
 const v=await serviceJSON(path,Math.min(timeout,17000)).catch(()=>null)
 if(v&&(v.rows?v.rows.every(sufficient)&&v.funds?.length===6:sufficient(v)))return v
 return directLoad(path,v)
}
function putRow(o){
 let j=currentRows.findIndex(x=>x.code===o.code)
 if(j<0)currentRows.push(o)
 else currentRows[j]=o
}
function redraw(){
 const screen=page==='market',before=screen?$('single')?.value:'',input=document.activeElement?.id
 if(screen){render();$('single').value=before||'';if(['query','single'].includes(input))$(input).focus()}
 else{list=currentRows.map(evaluate);snapshot=list[0].date;stamp()}
}
async function refreshAll(force=false){
 if(waiting)return
 waiting=true;statusText='正在核对最新交易日…';stamp()
 try{
  let r=await getJSON('/api/pool'+(force?'?refresh=1':''))
  let ok=0,total=r.rows.length;for(const fund of r.funds||[])if(fund.close>0)fundQuotes[fund.code]=fund
  for(let x of r.rows){
   let o=currentRows.find(a=>a.code===x.code)
   if(sufficient(x)&&(!o||x.date>=o.date)){putRow(x);ok++}
   else if(o)putRow({...o,failed:true})
  }
  for(let c of [...new Set([...Object.keys(account.holdings),...stars])].filter(c=>/^\d{6}$/.test(c)&&!fundQuotes[c]&&!r.rows.some(x=>x.code===c)).slice(0,12)){
    total++
    try{let x=await getJSON('/api/stock?code='+c+(force?'&refresh=1':''),24000);if(!sufficient(x))throw Error();putRow(x);ok++}catch{const x=currentRows.find(a=>a.code===c);if(x)putRow({...x,failed:true})}
  }
  let days=currentRows.map(x=>x.date).sort()
  statusText=(r.direct?'备用通道 · ':'')+`${ok}/${total} 报价 · ${new Date(r.at).toLocaleTimeString('zh-CN',{hour12:false})}${ok<total?' · 未更新项请核对':''}${days[0]!==days.at(-1)?' · 日期不一':''}`
 }catch{statusText='网络不可用，沿用已有数据';currentRows=currentRows.map(o=>({...o,failed:true}))}
 finally{waiting=false;redraw();if(page==='paper')paperPage()}
}
function boot(){openShared();if(online)refreshAll()}
async function oneStock(code){
 if(busy)return
 lastCode=code
 const saved=list.find(x=>x.code===code)
 if(!online)return saved?detail(code):updateHelp()
 if(saved&&idxRow(saved))return detail(code)
 busy=true
 modal('单股研究',`<p>正在读取 ${code} 的行情、财报和估值历史…</p>`)
 try{
  let x=await getJSON('/api/stock?code='+code+'&refresh=1',32000)
  if(!sufficient(x)){
   if($('panel').open)modal(x.name+'　'+code,`<p>行情 ${x.date} · ${fmt(x.close)} 元</p><div class="note warn">样本不足、估值非正或股息数据缺失，暂停评分。需要至少 241 条价格及 120 个有效正 PE 样本。</div>${reportHTML(x)}`)
   return
  }
  putRow(x);redraw();if($('panel').open)detail(code)
 }catch{
  if($('panel').open)modal('查询未完成',`<p>未取得 ${code} 的最新数据。请确认六位股票代码和网络，暂支持多数沪深 A 股和 920 开头的北交所股票。</p>${saved?btn('查看已有记录（'+saved.date+'）',`detail('${code}')`):''}`)
 }finally{busy=false}
}
function metrics(items){
 return `<div class="fields">${items.map(([n,x])=>`<div class="metric"><small>${n}</small><strong>${x}</strong></div>`).join('')}</div>`
}
function quality(o){
 let f=o.reports?.[0]
 if(!f||[f.roe,f.sales,f.growth].some(x=>x==null))return null
 const clamp=n=>Math.max(0,Math.min(100,n))
 return Math.round(.4*clamp(f.roe/15*100)+.35*clamp(50+2*f.growth)+.25*clamp(50+2*f.sales))
}
function reportHTML(o){
 let f=o.reports?.[0]
 if(!f)return `<div class="note">${idxRow(o)?'指数没有单一公司的财报。请核对成分股盈利与行业集中度。':'未获得定期报告，财务评分暂停。'}</div>`
 let yoy=x=>x==null?'—':pct(x),yi=x=>x==null?'—':fmt(x/1e8)
 return `<div class="stack"><p>报告期 ${f.date}　公告 ${f.notice||'—'}　·　${o.sector}</p>
 ${metrics([['营收（亿元）',yi(f.revenue)],['归母利润（亿元）',yi(f.profit)],['营收同比',yoy(f.sales)],['利润同比',yoy(f.growth)],['累计加权 ROE',val(f.roe,2,'%')],['每股收益（元）',val(f.eps)],['每股经营现金流（元）',val(f.cash)],['销售毛利率',val(f.margin,2,'%')]])}
 <div class="note">${f.growth==null?'缺少利润同比。':f.growth<0?'利润同比下降，请核对主营业务和非经常性损益。':f.growth>80?'利润增幅大，需排除低基数和一次性收益。':'关注增长能否持续。'}${o.group==='银行'?'银行的经营现金流与一般企业不可比，另查不良率、拨备、净息差和资本充足率。':f.cash!=null&&f.cash<0?'本期经营现金流为负，留意回款。':'核对自由现金流和负债。'}</div>
 <h3>同报告期对比 · 年初至期末累计</h3><div class="scroll"><table><thead><tr><th>期间</th><th>营收 / 亿</th><th>利润 / 亿</th><th>ROE</th></tr></thead><tbody>${o.reports.filter(v=>v.date.slice(5)===f.date.slice(5)).map(v=>`<tr><td>${v.date}</td><td>${yi(v.revenue)}</td><td>${yi(v.profit)}</td><td>${val(v.roe,2,'%')}</td></tr>`).join('')}</tbody></table></div>
 <small>财务观察分 ${quality(o)??'—'} / 100，仅作辅助，不计入综合分。累计 ROE ÷ 15% × 100 占 40%，净利同比和营收同比各以 50 加 2 倍增长百分点打分，占 35% 和 25%。单项限 0–100，报告期不同不宜横比。</small></div>`
}
function multi(o){
 let [a,b,c,d]=o.factors
 let models=[['相对价值',a*.8+b*.2,'80% 估值＋20% 股息'],['股息优先',b*.6+a*.2+c*.2,'60% 股息＋20% 估值＋20% 低波'],['低波防守',c*.6+a*.25+b*.15,'60% 低波＋25% 估值＋15% 股息'],['趋势过滤',d*.6+c*.4,'60% 趋势＋40% 低波']]
 return `<div class="stack"><p>不同侧重点下的评分。高分只表示符合该模型，仍须通过统一的风险条件。</p>${models.map(([n,x,t])=>`<div><div class="row"><h3>${n}</h3><b>${Math.round(x)} 分</b></div><div class="bar" style="margin:7px 0"><i style="width:${x}%"></i></div><small>${t}</small></div>`).join('')}
 <h3>综合分的四个输入</h3>${o.factors.map((x,i)=>`<div class="row"><span>${['估值 45%','股息 25%','低波 20%','趋势 10%'][i]}</span><b>${fmt(x,1)}</b></div>`).join('')}
 <p class="mut">财务观察分 ${quality(o)??'不适用'}。综合分独立计算，未取上述模型的平均值。模型权重未做历史最优化。</p></div>`
}


function detail(code,t=0){
 const o=list.find(x=>x.code===code)
 if(!o)return
 detailTab=t
 let q=o.quote,src=idxRow(o)?'https://www.csindex.com.cn/#/indices/family/detail?indexCode='+o.code:'https://data.eastmoney.com/gzfx/detail/'+o.code+'.html'
 const price=o.close*o.p20/o.pe
 const cond=o.checks.map(([name,ok],i)=>`<div class="listrow row"><span>${name}</span><b style="color:${ok?'var(--green)':'var(--gold)'}">${[val(o.rank,1,'%'),val(o.dy,2,'%'),val(o.vol,1,'%'),val(-o.dd,1,'%'),fmt(o.ma),o.points][i]}　${ok?'通过':'未过'}</b></div>`).join('')
 const main=`<div class="chart" id="detailchart"></div>
 ${stats([['PE',fmt(o.pe)],['PB',fmt(o.pb)],['股息率',val(o.dy,2,'%')],['PE 分位',val(o.rank,1,'%')]])}
 <p class="mut">近 240 日收盘价　·　PE ${o.peDate}　·　PB ${o.pbDate||o.ref||'—'}　·　股息 ${o.ref||'—'}</p>
 <div class="note">${o.checks.every(x=>x[1])?'已通过六项价格和风险条件，仍须核对经营变化。':'未通过 '+o.checks.filter(c=>!c[1]).map(c=>c[0]).join('、')+'。'}${o.group==='科技'?'科技股估值可能因盈利基数而剧烈变化。':o.group==='央企'?'央企身份不提供本金保障。':o.group==='银行'?'银行估值需结合资产质量判断。':idxRow(o)?'复核指数行业集中度与 ETF 跟踪误差。':'核实主营和财报。'}</div>
 <div class="row"><h3>分批候选条件</h3><b>${o.checks.filter(a=>a[1]).length}/6 通过</b></div>${cond}`
 const valuation=`<div class="stack"><p>历史 PE · ${o.days} 个正值样本　${o.pes[0]?.[0]} 至 ${o.pes.at(-1)?.[0]}</p>
 <div id="detailchart" class="chart"></div>
 ${stats([['20% 分位',fmt(o.p20)],['50% 分位',fmt(o.p50)],['80% 分位',fmt(o.p80)]])}
 <div class="note">盈利不变时，历史 20% 分位大约对应 <b>${fmt(price)}${idxRow(o)?' 点':' 元'}</b>。${o.date!==o.peDate?'行情与估值日期不同，此为近似换算。':''}这不是目标价。</div>
 <h3>估值情景 · 固定股本和分红</h3><div class="scroll"><table><thead><tr><th>价格变动</th><th>价格 / 点位</th><th>PE</th><th>股息率</th></tr></thead><tbody>${[-20,-10,0,10,20].map(n=>`<tr><td>${n}%</td><td>${fmt(o.close*(1+n/100))}</td><td>${fmt(o.pe*(1+n/100))}</td><td>${fmt(o.dy/(1+n/100))}%</td></tr>`).join('')}</tbody></table></div>
 <p>盈利若下降 20% 而价格不变，PE 将升至 ${fmt(o.pe/.8)} 倍。股息率按 ${o.ref} 参考值估算。图中为抽样展示，仅包含正 PE，亏损期间不参与分位。</p></div>`
 let rr=o.series.slice(-241),v=rr.map(r=>r[1])
 const prices=`<div class="stack">${metrics([['年化波动率',val(o.vol,1,'%')],['240 日最大回撤',val(o.dd,1,'%')],['200 日均线',fmt(o.ma)],['相对均线',pct(o.trend)],['当日最高',val(q?.top)],['当日最低',val(q?.bottom)],['换手率',idxRow(o)?'—':val(q?.turn,2,'%')],['总市值（亿元）',idxRow(o)?'—':val(q?.cap,0)]])}
 <h3>区间价格变化 · 不含分红</h3>${[5,20,60,120,240].map(n=>`<div class="row listrow"><span>近 ${n} 个交易日</span><b>${pct(100*(o.close/v.at(-1-n)-1))}</b></div>`).join('')}
 <p>近 240 日高点 ${fmt(Math.max(...v))}，低点 ${fmt(Math.min(...v))}。使用未复权价格，派息和拆股可能放大跌幅。样本停牌时按实际可用交易记录计。</p></div>`
 const blocks=[main,valuation,multi(o),prices,reportHTML(o)]
 modal(o.name+'　'+o.code,`
 <div class="row"><div class="ticker"><span class="num">${fmt(o.close)}</span>${q?.change!=null?'<b>'+pct(q.change)+'</b>':''}</div>${badge(o.status)}</div>
 <div class="mut">${o.date} ${q?.date===o.date?q.time:''}　·　${o.sector||o.group}${o.etf?'　ETF '+o.etf:''}　·　综合 ${o.points} 分</div>
 ${o.issues.length?'<div class="note warn">'+o.issues.join('。')+'</div>':''}
 <div class="row shareline">${shareButtons(code)}</div> <div class="tabs" style="margin:17px 0">${['概览','估值','多策略','风险','财报'].map((n,i)=>btn(n,`detail('${code}',${i})`,t===i?'on':'')).join('')}</div>
 ${blocks[t]}
 <div class="row loose" style="margin-top:18px">${link('核对数据',src)}${btn(stars.has(code)?'移出自选':'加入自选',`star('${code}');detail('${code}',${t})`,'primary')}</div>`)
 if(t<=1){let d=t===0?rr.slice(1):o.pes.filter(x=>x[1]>0);chart('detailchart',d.map(x=>x[0]),[{name:t?'PE':o.name,v:d.map(x=>x[1])}],151)}
}
