<script setup lang="ts">
import { standalone, useMarket } from '../market'
import { factorNames, strategies } from '@core/research'
const m = useMarket()
</script>
<template>
  <section class="card stack prose">
    <h2>如何读懂研究信号</h2>
    <p>
      先看报价和财报日期，再打开标的核对未通过的项目。综合分反映模型偏好，无法预测涨跌。不同策略各自打分，采用下列权重。
    </p>
    <div class="scroll">
      <table>
        <thead>
          <tr>
            <th>策略</th>
            <th v-for="n in factorNames" :key="n">{{ n }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="s in strategies" :key="s.name">
            <td>{{ s.name }}</td>
            <td v-for="(v, i) in s.weights" :key="i">{{ v }}%</td>
          </tr>
        </tbody>
      </table>
    </div>
    <h3>四项因子如何计算</h3>
    <p>
      估值为 100 减去正 PE 样本分位数。股息得分为股息率除以所属组门槛再乘 80，上限 100。门槛为宽基
      2.5%、红利及银行 4.5%、科技 2%、央企和其他个股 4%。
    </p>
    <p>
      低波得分为 100 减去两倍年化波动百分点，最低为 0。以近 240 个日收益的总体标准差乘 √242
      估算波动。价格不低于 200 日均线时趋势得 100 分，其余得 30 分。分红与拆股可能影响未复权价格。
    </p>
    <h3>信号的判断顺序</h3>
    <p>
      优先检查数据是否过期。数据有效且 PE 分位达到 {{ m.pref.high }}%
      时显示估值偏高。其余标的若波动或回撤超限，或最近报告利润非正、利润同比缺失或低于
      −20%，显示风险偏高。行情和 PE 日期不一致、行情或 PE 超过 7 天、股息参考超过 35
      天、个股缺报价或财报超过 200 天，以及快照降级时暂停候选。
    </p>
    <p>
      通过上述检查后，还需同时满足 PE 分位不超过 {{ m.pref.pe }}%、股息达标、年化波动不超过
      {{ m.pref.vol }}%、标的历史回撤幅度不超过 {{ m.pref.loss }}%、价格不低于 200 日均线、综合分至少
      70。全部通过标为“建议买入”，只表示可进一步研究分批买入。其余综合分不足 60 分为“暂不买入”，60
      分以上仅差一项为“接近达标”，其他为“继续观察”。<RouterLink to="/plan">修改参数</RouterLink>
    </p>
    <p>
      财务观察分单列。累计加权 ROE 除以 15% 再乘 100 占 40%，利润同比和营收同比各以 50
      加两倍增长百分点计分，权重分别为 35% 和 25%。各项限于 0 到 100 分。不同报告期不宜直接比较。
    </p>
  </section>
  <section class="card stack prose">
    <h2>数据、回测与隐私</h2>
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
      提供报价与历史行情。日线不足 241 条、有效正 PE 样本不足 120 个或关键估值缺失时暂停新股评分。
    </p>
    <p>
      回测使用内置 ETF 历史复权收益序列，按共同交易日计算。固定收益按每年 242
      个交易日折算，单边成本按权益成交额扣减。仅比较三种仓位规则，不检验当前个股评分的预测能力。税费、流动性和跟踪偏差可能改变结果。
    </p>
    <p>
      模拟盘不会向券商下单。持仓、资金、自选和偏好仅存当前浏览器，清除站点数据会丢失，共用同一浏览器配置可互相看到。查询和刷新会把证券代码发送给行情服务，服务方可见网络地址。分享链接只携带证券代码。
    </p>
    <a href="https://github.com/tongmichael/qingheng-web" rel="noreferrer" target="_blank"
      >查看 GitHub 源码</a
    >
  </section>
</template>
