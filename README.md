# 青衡 · A 股研究工作台

[打开网站](https://tongmichael.github.io/qingheng-web/) · [原网址](https://qingheng-markets.famousskunk16384.chatgpt.site/)

自选和模拟记录保存在各自网址的浏览器里，换网址不会自动同步。

## 0.5 · 搜索、简明评估与全行业复核

- 在「市场观察」顶部输入股票简称或六位代码，点「加入标的池」。无本地记录首次展示 10 个行业样例，已有记录保留原名单。指数在走势图左上角切换。
- 个股详情顶部提供「一句话评估」，解释估值高低、数据不足和指标分歧。
- [算法、开源参考、数据和复现入口](research/industry05/README.md) · [771 只 A 股与 32 个行业的分组结果](research/industry05/RESULTS.md)。同行市净率在部分复核样本中失效，公共分保持不变。

## 0.4.1 · 估值与经营检查

- 市场观察、个股详情和导出表显示「当前估值」。收盘估值与盘中报价分列。
- 点击股票查看「估值」。一般企业展示八项质量检查和六类风险，银行显示四项指标的同期变化。证券、保险与房地产不套用一般企业模型。
- 科技股同步反推五年增长率、所需利润率与最短达标期。静态网站可从策略说明进入交互试算和分组检验。
- [算法说明与接手入口](research/tech/QUALITY.md) · [同样本回测](research/tech/comparison.md) · [在线试算](https://tongmichael.github.io/qingheng-web/tech-lab/index.html)。质量与反向估值试验没有稳定改善排序，保持价格初筛独立。

### 本地校验及发布

Node.js 24 与 pnpm。安装依赖后运行 pnpm test、pnpm typecheck、pnpm build:static，再运行 pnpm test:e2e。源码分支为 v1，GitHub Pages 使用 gh-pages 根目录。发布静态构建并保留 .nojekyll，不要提交原始行情缓存。收盘数据更新后用 pnpm refresh:quality 重新生成对应存档，并核对代码、日期与价格。

## 既有功能

- 32 套行业权重共用五档估值标签，个人设置不影响评分。
- 科技股可查看当前价格需要多快的营收增长。策略说明新增试算和历史检验。
- 标的池新增「买入建议」，点击查看依据。表头、名称和操作列保持固定。

## 项目目录

~~~text
qingheng-web/
├─ apps/
│  ├─ api/                           本地后端
│  │  ├─ src/
│  │  │  ├─ main.ts                  启动服务
│  │  │  ├─ app.ts                   接口和路由
│  │  │  └─ market.service.ts        行情查询与缓存
│  │  └─ tsconfig.json               后端编译配置
│  └─ web/                           网站前端
│     ├─ index.html                  网页入口
│     ├─ public/tech-lab/
│     │  └─ index.html               科技股增长试算
│     ├─ public/valuation-lab/
│     │  └─ index.html               评分历史检验页
│     ├─ src/
│     │  ├─ pages/
│     │  │  ├─ Market.vue            市场观察与标的池
│     │  │  ├─ Paper.vue             模拟交易
│     │  │  ├─ Plan.vue              我的策略管理
│     │  │  ├─ Lab.vue               仓位回测
│     │  │  ├─ Rules.vue             策略说明
│     │  │  └─ Gold.vue              独立行情页
│     │  ├─ components/
│     │  │  ├─ Chart.vue             走势图
│     │  │  ├─ Detail.vue            标的详情
│     │  │  ├─ ScoreHint.vue         评分提示
│     │  │  ├─ TechnologyReview.vue  科技股增长测算
│     │  │  ├─ RatingGuide.vue       算法说明与试算
│     │  │  ├─ RatingSteps.vue       逐项换算
│     │  │  └─ GoldComparison.vue    跨市场对比
│     │  ├─ App.vue                  导航与页面布局
│     │  ├─ main.ts                  前端入口
│     │  ├─ market.ts                行情、自选与模拟账户
│     │  ├─ standard.ts              指数名单与补充行情
│     │  ├─ format.ts                数字显示和导出
│     │  ├─ signals.css              表格与信号样式
│     │  └─ style.css                全站样式
│     ├─ vite.config.ts              网站打包配置
│     └─ tsconfig.json               前端编译配置
├─ packages/
│  ├─ core/                          计算逻辑
│  │  ├─ industry-value.ts           当前行业评分
│  │  ├─ rating-tags.ts              统一估值标签
│  │  ├─ security-review.ts          个股评价和报表转换
│  │  ├─ tech-dcf.ts                 从价格反推增长
│  │  ├─ valuation.ts                旧版评分，供对照
│  │  ├─ research.ts                 收盘日、评级与风险
│  │  ├─ indicators.ts               均线等指标
│  │  ├─ backtest.ts                 仓位回测
│  │  ├─ trading.ts                  模拟成交与费用
│  │  ├─ types.ts                    共用数据格式
│  │  ├─ gold.ts                     独立行情计算
│  │  └─ gold-comparison.ts          汇率换算
│  └─ market/                        行情数据
│     ├─ data/
│     │  ├─ close-book.json          评分用收盘数据
│     │  ├─ snapshot.json            标的池存档
│     │  ├─ history.json             回测样本
│     │  ├─ shanghai.json            上证指数
│     │  ├─ indices.json             指数成分
│     │  └─ gold.json                补充行情存档
│     ├─ providers/
│     │  ├─ sources.ts               行情和财报
│     │  ├─ indicator.ts             指数数据
│     │  └─ transport.ts             下载和解码
│     ├─ index.ts                    标的池和收盘评级
│     ├─ technology.ts               科技股财报与市值
│     ├─ members.ts                  读取指数名单
│     ├─ extension.ts                补齐回测行情
│     ├─ reference.ts                备用数据
│     └─ gold.ts                     独立行情接口
├─ research/ashare/                  个股评分的历史检验
│  ├─ README.md                      研究入口
│  ├─ METHOD.md                      检验方法
│  ├─ RESULTS.md                     结果表
│  ├─ evidence.json                  汇总数据
│  ├─ fetch.mjs                      读取历史数据
│  ├─ panel.mjs                      按月计算分数
│  ├─ evaluate.mjs                   比较分组表现
│  ├─ archive.mjs                    保存检验结果
│  ├─ lab.template.html              检验页模板
│  └─ build-web.mjs                  生成检验页
├─ research/tech/                    科技股专项检验
│  ├─ README.md                      研究入口
│  ├─ METHOD.md                      参数与算法
│  ├─ RESULTS.md                     结果与局限
│  ├─ evidence.json                  检验数据汇总
│  ├─ fetch.mjs                      读取财报与市值
│  ├─ panel.mjs                      匹配财报和行情
│  ├─ evaluate.mjs                   检验各组表现
│  ├─ report.mjs                     生成结果表
│  ├─ lab.template.html              试算页模板
│  └─ build-web.mjs                  生成试算页
├─ scripts/
│  ├─ close-book.ts                  更新收盘存档
│  └─ refresh-gold.ts                更新补充行情
├─ tests/
│  ├─ api.test.ts                    接口测试
│  ├─ core.test.ts                   计算与交易测试
│  ├─ industry-value.test.ts         行业评分测试
│  ├─ tech-review.test.ts            科技股测算和标签测试
│  ├─ valuation.test.ts              旧版对照测试
│  ├─ gold.test.ts                   独立行情测试
│  └─ user.spec.ts                   电脑和手机操作测试
├─ README.md                         本页
├─ package.json                      依赖和命令
├─ pnpm-lock.yaml                    依赖版本
├─ pnpm-workspace.yaml               项目安装配置
├─ playwright.config.ts              浏览器测试配置
├─ tsconfig.json                     共用编译配置
├─ .prettierrc.json                  代码格式
├─ .gitattributes                    文本处理规则
└─ .gitignore                        不提交的文件
~~~
