<script setup lang="ts">
import { refs } from '@core/indicators'
import { indices, useStandard } from '../standard'
import { consUrl } from '../../../../packages/market/members'
const std = useStandard()
import { standalone, useMarket } from '../market'
import RatingGuide from '../components/RatingGuide.vue'
const m = useMarket()
</script>
<template>
  <RatingGuide />
  <details class="card prose">
    <summary>附录 · 指数名单与技术指标（不参与综合分）</summary>
    <div class="stack" style="margin-top: 14px">
      <p>官方指数样本、趋势、动量和股息率单独展示，不参与综合分。指数入选不表示买入时机。</p>
      <h3>官方名单如何选股</h3>
      <p>
        以<a :href="refs.dividend" target="_blank" rel="noreferrer">中证红利低波动指数编制方案</a
        >为例，样本空间要求过去三年连续现金分红，规模与成交金额满足条件，再检查平均股利支付率。按三年平均现金股息率选出前
        75 名，再按一年波动率由低至高选出 50 名。实际调整还包括老样本保留等细则。
      </p>
      <p>
        下表直接读取中证指数公布的名单。标的池只展示当前关注股票和名单的交集，指数本身不作为股票匹配。点击名称可查看原始名单。
      </p>
      <div class="scroll">
        <table>
          <thead>
            <tr>
              <th>官方样本表</th>
              <th>代码</th>
              <th>数量</th>
              <th>名单日期</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(s, i) in indices" :key="s.code">
              <td>
                <a :href="consUrl(s.code)" target="_blank" rel="noreferrer">{{ s.name }}</a>
              </td>
              <td>{{ s.code }}</td>
              <td>{{ std.books[i].members.length }}</td>
              <td>{{ std.books[i].date }} {{ std.books[i].fallback ? '快照' : '' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <h3>价格指标如何复算</h3>
      <p>
        <a :href="refs.macd" target="_blank" rel="noreferrer">MACD</a> 快线等于 12 期指数均线减去 26
        期指数均线，信号线为快线的 9
        期指数均线。指数均线以首段简单均值起算。快线上穿、下穿信号线分别标为当日金叉和死叉。盘中可能变化。
      </p>
      <p>
        <a :href="refs.rsi" target="_blank" rel="noreferrer">RSI</a> 用 14 期 Wilder
        平滑的上涨幅度除以上涨与下跌幅度之和，再乘 100。高于 70 或低于 30
        分别是传统的超买、超卖区间。强趋势下可持续很久，两者都不是自动买卖指令。
      </p>
      <p>
        <a :href="refs.sma" target="_blank" rel="noreferrer">简单均线</a>为最近 50 或 200
        个观测值的平均数。A 股和指数基于最近 241
        个价格观测，使用未复权收盘和可得盘中价，和使用复权价的平台可能不同。PE
        分位按近期有效正值样本中不高于当前 PE 的比例计算。
      </p>
    </div>
  </details>
  <details class="card prose">
    <summary>附录 · 行情、仓位回测与隐私</summary>
    <div class="stack" style="margin-top: 14px">
      <p>
        当前为{{
          standalone
            ? '静态网站，打开和刷新时由浏览器直连数据源'
            : '本地服务，行情经 NestJS 查询并缓存约 5 分钟'
        }}。报价成功 {{ m.synced }} / {{ m.list.length + m.failed.length }}，ETF 报价
        {{ m.pool.funds.filter((x) => !x.fallback).length }} /
        {{ m.pool.funds.length }}。请分开核对报价、PE、PB 与股息日期。指数 PB
        来自理杏仁历史快照，不计入评分。跨域限制、网络、节假日和停牌可能造成延迟。只取到报价时保留原估值日。
      </p>
      <p>
        <a href="https://www.csindex.com.cn/" target="_blank" rel="noreferrer">中证指数</a>
        提供指数行情、估值及股息参考，<a
          href="https://data.eastmoney.com/"
          target="_blank"
          rel="noreferrer"
          >东方财富</a
        >
        提供个股估值与定期报告，<a href="https://stock.qq.com/" target="_blank" rel="noreferrer"
          >腾讯证券</a
        >
        提供报价与历史行情。行情需要至少 241 条日线。正市盈率样本不足 120
        个时，仅隐藏日线分位和相关试算，行业评分另行核对月度数据。
      </p>
      <p>
        回测使用内置 ETF 历史含分红收益序列，并尝试补齐最新共同交易日，按共同交易日计算。固定收益按每年
        242
        个交易日折算，单边成本按权益成交额扣减。仅比较三种仓位规则，不检验当前个股评分的预测能力。税费、流动性和跟踪偏差可能改变结果。
      </p>
      <p>
        模拟盘不会向券商下单。持仓、资金、自选和偏好仅存当前浏览器，清除站点数据会丢失，共用同一浏览器配置可互相看到。查询和刷新会把证券代码发送给行情服务，服务方可见网络地址。分享链接只携带证券代码。
      </p>
      <a href="https://github.com/tongmichael/qingheng-web" rel="noreferrer" target="_blank"
        >查看 GitHub 源码</a
      >
    </div>
  </details>
</template>
