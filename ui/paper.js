'use strict'
const fundQuotes=Object.fromEntries(etfBase.map(x=>[x.code,x]))
const createAccount=(start=100000)=>({start,cash:start,holdings:{},logs:[],version:0})
let account=read('account',createAccount()),paperTab=0
const money=x=>Math.round(x*100)/100
function processOrder(acc,stock,side,qty,maxPct,reason='',time=Date.now(),locked=false){
 const a=structuredClone(acc),{code,name,close:price,date}=stock
 if(!Number.isFinite(price)||price<=0||!Number.isSafeInteger(qty)||qty<100||qty%100!==0||!['buy','sell'].includes(side))throw Error('请输入 100 的正整数倍')
 const prev=a.holdings[code]||{qty:0,basis:0,code,name,date,close:price}
 const value=money(price*qty),fee=money(Math.max(5,value*.0003)+(side==='sell'&&!stock.fund?value*.0005:0))
 const buy=side==='buy',change=money(value*(buy?-1:1)-fee)
 if(buy&&a.cash+change<0)throw Error('可用资金不足，试试减少数量')
 if(!buy&&qty>prev.qty)throw Error('卖出数量不能超过当前持仓')
 if(!buy&&locked&&qty>prev.qty-a.logs.filter(z=>z.code===code&&z.date===date&&z.side==='buy').reduce((s,x)=>s+x.qty,0))throw Error('按模拟 T+1 规则，当前行情日买入的份额不能卖出')
 if(a.cash+change<0)throw Error('可用现金不足以支付费用')
 let basis=buy?0:money(prev.basis*qty/prev.qty),realized=buy?0:money(change-basis)
 const next={code,name,date,close:price,qty:prev.qty+(buy?qty:-qty),basis:money(prev.basis+(buy?-change:-basis))}
 if(next.qty)a.holdings[code]=next
 else delete a.holdings[code]
 a.cash=money(a.cash+change)
 const exposure=Object.values(a.holdings).reduce((sum,x)=>sum+x.qty*x.close,0),net=money(a.cash+exposure),weight=100*exposure/net
 if(buy&&weight>maxPct+1e-8)throw Error('交易后权益占比 '+weight.toFixed(1)+'%，超过 '+maxPct+'% 上限。请减少数量。')
 const entry={code,name,price,date,side,qty,value,fee,realized,time,reason,net,cash:a.cash,weight}
 a.logs.push(entry);a.version++
 return a
}
function instruments(){
 const x=Object.values(fundQuotes).map(v=>({...v,fund:true}))
 return x.concat(list.filter(a=>!idxRow(a)))
}
function mark(){
 const a=structuredClone(account)
 for(const x of Object.values(a.holdings)){
   const t=instruments().find(z=>z.code===x.code)
   if(t&&t.date>=x.date){x.date=t.date;x.close=t.close}
 }
 return a
}
const cashText=x=>'¥'+fmt(x)
function commit(a){
 try{
  if(JSON.stringify(read('account',createAccount()))!==JSON.stringify(account))throw Error('其他页面已操作该账户。请刷新本页，再重新确认。')
  localStorage.setItem('qh1account',JSON.stringify(a));account=a;return true
 }catch(e){alert(e.message||'当前浏览器不能保存账户。');return false}
}
function openPaper(){
 $('panel').close()
 if(page!=='paper')location.hash='paper'
 else paperPage()
}
function paperPage(){
 const a=mark(),log=a.logs.slice().reverse(),h=Object.values(a.holdings),value=h.reduce((t,x)=>t+x.qty*x.close,0),total=value+a.cash,profit=total-a.start,w=100*value/total,fees=log.reduce((z,x)=>z+x.fee,0),realized=log.reduce((z,x)=>z+x.realized,0)
 $('main').innerHTML=heading('模拟盘','练习账户 · 虚拟资金仅存当前浏览器，不会提交真实订单。',`<div class="row">${btn('账户设置','accountSetup()')}${btn('模拟买入','order()','primary')}</div>`)+`
 <div class="grid papergrid">
 <section class="dark">
 <div class="row"><div class="light">${icon('paper',19)} 账户总资产（元）</div><small>初始 ${yuan(a.start)}</small></div>
 <div class="bigmoney">${fmt(total)}</div>
 <div class="light">累计盈亏　${cashText(profit)}　${pct(100*profit/a.start)}</div>
 ${stats([['可用资金',fmt(a.cash)],['持仓市值',fmt(value)],['累计费用',fmt(fees)]])}</section>
 <div class="box stack"><div class="row"><h2>权益仓位</h2>${btn('修改上限','settings()','smallbtn')}</div>
 <div class="row"><b class="num">${fmt(w,1)}%</b><small>个人上限 ${pref.max}%</small></div>
 <div class="gauge"><i style="width:${Math.min(100,w)}%"></i><b style="left:${pref.max}%"></b></div>
 <p>${w>pref.max?'已超过上限，暂停新增买入。':'按上限还可配置约 '+yuan(Math.max(0,total*pref.max/100-value))+'（未扣费用）。'}若持仓同步跌 20%，账户约减少 ${yuan(value*.2)}。</p>
 </div></div>
 <section class="box stack"><div class="row loose"><div class="tabs">${['当前持仓 '+h.length,'交易记录 '+log.length,'收益复盘'].map((s,i)=>btn(s,'paperTab='+i+';paperPage()',i===paperTab?'on':'')).join('')}</div>
 ${log.length?btn('导出流水','tradeCSV()','smallbtn'):''}</div>
 <div id="ledger"></div></section>
 <div class="note">按最近可得行情即时模拟，可在休市时练习。每笔按 0.03% 收取模拟佣金，最低 5 元，卖出股票另计 0.05% 模拟税费。未模拟分红、拆股、真实撮合、涨跌停、停牌与滑点。价格可能延迟。${read('t1',false)?'已开启 T+1 练习限制。':'默认允许当场反向练习，可在账户设置开启 T+1。'}</div>
 <div class="row loose"><small>${statusText}　·　持仓以所列日期估值；取数失败沿用最近参考价。</small>${btn('刷新价格',online?'refreshAll(true)':'updateHelp()','smallbtn')}</div>`
 let ledger=$('ledger')
 if(!paperTab){
  ledger.innerHTML=h.length?`<div class="scroll"><table><thead><tr><th>标的 / 行情日</th><th>持有数量</th><th>成本 / 参考价</th><th>市值</th><th>浮动盈亏</th><th>操作</th></tr></thead><tbody>${h.map(x=>`<tr><td><b>${x.name}</b><br><small>${x.code} · ${x.date}</small></td><td>${x.qty}</td><td>${fmt(x.basis/x.qty,3)} / ${fmt(x.close,3)}</td><td>${cashText(x.qty*x.close)}</td><td>${cashText(x.qty*x.close-x.basis)}<br><small>${pct(100*(x.qty*x.close/x.basis-1))}</small></td><td>${btn('买入',`order('${x.code}')`,'smallbtn')} ${btn('卖出',`order('${x.code}','sell')`,'smallbtn')}</td></tr>`).join('')}</tbody></table></div>`:`<div class="empty"><h2>还没有模拟持仓</h2><p>可以从一笔小额交易开始，观察费用和仓位变化。</p><div class="tags">${btn('沪深300 ETF','order(\'510300\')','primary')}${btn('招商银行','order(\'600036\')')}${btn('查看标的池',"location.hash='market'")}</div></div>`
 }else if(paperTab===1){
  ledger.innerHTML=log.length?`<div class="scroll"><table><thead><tr><th>操作时间</th><th>标的</th><th>数量</th><th>价格 / 行情日</th><th>费用</th><th>现金余额</th><th>交易理由</th></tr></thead><tbody>${log.map(x=>`<tr><td>${new Date(x.time).toLocaleString('zh-CN')}</td><td>${x.name}</td><td>${x.side==='buy'?'买入':'卖出'} ${x.qty}</td><td>${fmt(x.price,3)}<br><small>${x.date}</small></td><td>${fmt(x.fee)}</td><td>${fmt(x.cash)}</td><td>${x.reason}</td></tr>`).join('')}</tbody></table></div>`:'<p>成交后会在这里保留时间、参考价、费用和交易理由。</p>'
 }else{
  ledger.innerHTML=stats([['已实现盈亏',cashText(realized)],['浮动盈亏',cashText(profit-realized)],['交易笔数',log.length]])+'<div class="chart" id="pnl"></div><p>图中仅记录每笔模拟成交后的资产变化和当前估值，不是每日净值。</p>'
  let history=[a.start,...a.logs.map(x=>x.net),total]
  chart('pnl',history.map((_,i)=>'记录编号 '+(i===0?'初始':i===history.length-1?'当前':String(i).padStart(2,'0'))),[{name:'账户收益',v:history.map(x=>100*(x/a.start-1))}],180,true)
 }
}
function accountSetup(){
 modal('模拟账户设置',`<form id="acct" class="stack"><p>起始资金与仓位规划的本金分开设置。清除站点数据会删除本机交易记录。</p>
 <label><input type="checkbox" id="t1" ${read('t1',false)?'checked':''}> 开启 T+1 练习限制，同一行情日买入份额不可卖出</label><div>${btn('保存交易规则',"saveLock()",'primary').replace('<button','<button type="button"')}</div>
 <div class="note warn">重建账户将清除当前模拟持仓及流水，请先导出记录。</div>
 <label>初始资金（元）　<input id="seed" required type="number" min="1000" max="100000000" step="100" value="${account.start}"></label><div><button>重建练习账户</button></div></form>`)
 $('acct').onsubmit=e=>{e.preventDefault();if(confirm('确定清空本浏览器的模拟持仓和全部流水？')&&commit(createAccount(+$('seed').value))){paperTab=0;openPaper()}}
}
function saveLock(){save('t1',$('t1').checked);openPaper()}
function order(code='510300',side='buy'){
 const underlying=list.find(x=>x.code===code)
 if(underlying&&idxRow(underlying))code=underlying.etf
 let all=instruments(),sel=all.find(x=>x.code===code)
 if(!sel)return modal('暂不可交易','<p>请先在市场观察中查询该股票，获取有效价格后再试。</p>')
 const start=mark(),owned=start.holdings[code]?.qty||0
 modal('模拟交易',`<form id="ticket" class="stack"><div class="tabs">${['buy','sell'].map((key,j)=>btn(['买入','卖出'][j],`order('${code}','${key}')`,side===key?'on':'').replace('<button','<button type="button"')).join('')}</div>
 <select style="width:100%" aria-label="交易标的" onchange="order(this.value,'${side}')">${all.map(x=>`<option value="${x.code}" ${code===x.code?'selected':''}>${x.name} · ${x.code}</option>`).join('')}</select>
 <div><small>${sel.date} 参考价，非实时成交　·　持有 ${owned}</small><h2>¥${fmt(sel.close,sel.fund?3:2)}</h2></div>
 <div class="fields"><label>数量（每手 100）<input required id="qty" type="number" min="100" step="100" value="100"></label><label>交易理由<select id="why"><option>定期投入</option><option>估值变化</option><option>趋势信号</option><option>降低风险</option><option>策略练习</option></select></label></div>
 <div id="review"></div><div class="row"><small>仅在本机记账</small><button id="place" class="primary">确认模拟${side==='buy'?'买入':'卖出'}</button></div></form>`)
 function update(){
  try{
    const a=processOrder(start,sel,side,+$('qty').value,pref.max,$('why').value,Date.now(),read('t1',false))
    let x=a.logs.at(-1)
    $('review').innerHTML=`<div class="fields">${[['交易金额',cashText(x.value)],['模拟费用',cashText(x.fee)],['剩余现金',cashText(a.cash)],['交易后仓位',fmt(x.weight)+'%']].map(([k,v])=>`<div class="metric"><small>${k}</small><b style="display:block">${v}</b></div>`).join('')}</div>`
    $('place').disabled=false;return a
  }catch(err){$('review').textContent=err.message;$('place').disabled=true}
 }
 $('qty').oninput=update;update()
 $('ticket').onsubmit=e=>{e.preventDefault();let a=update();if(a&&commit(a)){if(!sel.fund)save('stars',[...stars.add(code)]);paperTab=0;openPaper();toast('已记录模拟交易')}}
}
function tradeCSV(){
 download('模拟流水.csv',['操作时间,代码,名称,行情日,方向,价格,数量,交易额,费用,已实现盈亏,现金余额,理由',...account.logs.map(x=>[new Date(x.time).toISOString(),x.code,x.name,x.date,x.side,x.price,x.qty,x.value,x.fee,x.realized,x.cash,x.reason].join(','))].join('\r\n'))
}
function shareButtons(code){return btn('分享标的',`shareSite('${code}')`,'smallbtn')+btn('模拟交易',`order('${code}')`,'primary smallbtn')}
async function shareSite(code=''){
 let url=new URL('/',location.href)
 if(code)url.searchParams.set('symbol',code)
 try{await navigator.clipboard.writeText(url.href);alert('链接已复制，仅分享网页和标的代码。对方使用自己的参数和最新数据。')}
 catch{prompt('复制链接，不含账户信息',url.href)}
}
function openShared(){
 const code=new URLSearchParams(location.search).get('symbol')
 if(!/^\d{6}$/.test(code))return
 if(list.some(v=>v.code===code))detail(code)
 else oneStock(code)
}
function updateHelp(){modal('数据与隐私','<div class="stack"><p>进入网页时尝试获取市场行情，服务端可缓存约 5 分钟。非交易日显示上次行情。网络异常时保留已标日期的快照。指数市净率为静态参考，不参与评分。</p><p>自选、资金偏好与模拟交易仅保存在本机浏览器。同一设备请用不同浏览器用户配置隔离。查询时会把证券代码发送给本站和数据提供方，服务器不接收本金或交易记录。</p><p>分享链接只带标的代码，评分会随行情和个人偏好变化。本站用于研究和模拟，不提供券商下单或确定收益。</p></div>')}
