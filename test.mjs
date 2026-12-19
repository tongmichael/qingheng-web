import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
import worker from './dist/server/index.js'
let text=fs.readFileSync('ui/paper.js','utf8')
let ctx={structuredClone,read:(k,d)=>d,etfBase:[]}
vm.runInNewContext(text+';this.seed=createAccount',ctx)
let x=ctx.seed(),s={code:'600036',name:'测试',close:42,date:'2026-12-18'}
let t=(a,side,n,locked=false)=>ctx.processOrder(a,s,side,n,15,'',Date.now(),locked)
let a=t(x,'buy',200)
assert.equal(a.cash,91595)
assert.equal(x.cash,100000)
assert.throws(()=>t(a,'buy',200))
assert.throws(()=>t(a,'sell',300))
assert.throws(()=>t(a,'sell',100,true))
assert.throws(()=>t(a,'sell',10))
assert.throws(()=>t(a,'buy',10000))
s.close=43;s.date='2026-12-21'
let b=t(a,'sell',100,true)
assert.equal(b.logs.at(-1).realized,90.35)
let c=t(b,'sell',100,true)
assert.equal(c.cash,100180.70)
assert.equal(Object.keys(c.holdings).length,0)
let r=await worker.fetch(new Request('https://local/api/stock?code=INVALID'))
assert.equal(r.status,400)
assert.equal((await worker.fetch(new Request('https://local/worker/base.js'))).status,404)
console.log('Paper trading, T+1, position cap, realized P&L and routes OK')
