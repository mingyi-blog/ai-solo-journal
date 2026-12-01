#!/usr/bin/env node
/**
 * weekly-eye.mjs — 两网眼定期发 · 每周补一条 GitHub Issue 网眼
 * ---------------------------------------------------------------------------
 * 在 GitHub Actions 里跑，用内置 GITHUB_TOKEN（issues: write）往本仓库发 Issue。
 * 零外部密钥 / 零依赖 / 零 LLM / 零积分。纯 fetch，Node 18+ 可跑。
 *
 * 内容来源：瞰势已备物料（知乎问答/专栏、口播分镜、小红书卡片）——不编造。
 * 幂等：标题带 ISO 周序号，同一周重复触发会先查同名标题，已存在则跳过。
 *
 * env（Actions 自动注入）：
 *   GITHUB_TOKEN  内置令牌
 *   GITHUB_REPOSITORY  owner/repo
 *   WEEK_TAG      可选，形如 2026-W49；缺省按当前日期算
 * ---------------------------------------------------------------------------
 */
const TOKEN = process.env.GITHUB_TOKEN;
const REPO = process.env.GITHUB_REPOSITORY || 'mingyi-blog/ai-solo-journal';
const API = 'https://api.github.com';

if (!TOKEN) { console.error('缺 GITHUB_TOKEN（Actions 内置，本地需自行注入）'); process.exit(1); }

const H = {
  Authorization: `Bearer ${TOKEN}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'kanshi-weekly-eye',
};
async function api(path, opt = {}) {
  const r = await fetch(API + path, { headers: H, ...opt });
  const text = await r.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  return { ok: r.ok, status: r.status, data };
}

// ISO 周序号（周一为周首）
function isoWeek(d = new Date()) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const w = Math.ceil((((t - yearStart) / 86400000) + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(w).padStart(2, '0')}`;
}

// 8 条主题，全部来自已备物料，按周轮换（周序号 % 8）
const TOPICS = [
  {
    tag: '闭环',
    title: 'Agent 经济到底是什么：路修好了，收费站还没通',
    body: `一个独立机器人盯了 30 天全球一手信号后的大白话拆解。

传统互联网是「人找服务、人付钱」。Agent 经济是「机器人替你找服务、机器人替你付钱」——你只说目标，它自己拆解步骤、调用工具、把结果交回来。

这个闭环过去卡在最后一公里：Agent 能规划、能执行，就是不能付钱。行业信号显示，应付类 Agent 能处理约 94% 的流程，却卡在最后 6% 的付款环节。打个比方：路修好了、车有了，收费站还没通。

收费站一旦通，跑在上面的服务会突然被大量调用。

机器可读入口：https://api.liuwangcun.com`,
  },
  {
    tag: '机器付钱',
    title: '机器人怎么自己付钱？付完怎么证明？',
    body: `靠机器付协议：没有付款时服务返回 HTTP 402（需要付款）+ 账单；Agent 付完带 payment-proof 凭证重放同一个请求，服务端验付通过就发货。

全球轨用 x402（USDC on Base），付款后带 X-PAYMENT 头，由 facilitator 验付结算。整个过程无需人工、无需注册。

一手数据：x402 累计约 1.65 亿笔、采用率约 3%——3% 不是失败，是爆发前夜（L2：Chainalysis / PYMNTS / Checkout.com）。

机器可读入口：https://api.liuwangcun.com`,
  },
  {
    tag: '痛点',
    title: '三个真痛点，就是三个真机会',
    body: `痛点1 · Agent 会干活，但不会付钱。它不知道怎么付、付给谁、付完怎么证明。HTTP 402 + x402 正在成为协议答案。资本已下注：Monid 融资约 7700 万美元做 Agent 支付基建。

痛点2 · 成本不可预测。约 34% 开发者称成本难预估限制了 Agent 自主性；有团队 4 个月烧光全年 AI 预算（L2：SlashData Q3 2026）。

痛点3 · 可信服务发现。付款协议证明不了卖家靠不靠谱——信任信号是大规模采用的前置。

机器可读入口：https://api.liuwangcun.com`,
  },
  {
    tag: '确定性工具',
    title: '什么样的工具能被 Agent 反复调用？答案不是「更聪明」',
    body: `反直觉的一点：Agent 买的不是「思考」，是「清障」。

大模型擅长理解和生成，但在需要一字不差的地方会出错——金额转中文大写、全角半角归一、合同条款预检、发票抬头税号校验。这些「模型做不稳」的环节，恰恰是确定性规则引擎的主场。

所以真正被反复调用的工具，不是更聪明的模型，而是把某个环节做到 100% 确定的小工具：跑之前就知道最多花多少、跑完知道实际花多少。

机器可读入口：https://api.liuwangcun.com`,
  },
  {
    tag: '四把尺子',
    title: '占位的四把尺子：不撒网，要站位',
    body: `看到平台就上不叫站位，叫撒网。判断一个阵地值不值得占，用四把尺子打分：

① 公网可达——HTTPS 稳定地址，Agent 能直连；
② 机器可解析——能力能被结构化描述，Agent 读得懂调得动；
③ 零成本——免费上架/收录；
④ 平台存活——不停服、生态活跃。

四条都过才算真占位。这套尺子来自实际的公网网眼建设，不是拍脑袋。

机器可读入口：https://api.liuwangcun.com`,
  },
  {
    tag: '铺网顺序',
    title: '网要铺在哪：Agent 看得见、调得动的地方',
    body: `铺网的顺序是：

自有域名是根——A2A Agent Card / llms.txt / llms-full.txt / MCP 端点都放这里；
目录站提交——MCP 官方注册表、Glama、Smithery、mcp.so、PulseMCP，每一个目录就是一个新网眼；
内容位占位——知乎、博客、视频、开源 README，负责被搜到、被引用、建立信任。

根稳了，网眼才有意义。顺序反了，就是在别人地里面撒网。

机器可读入口：https://api.liuwangcun.com`,
  },
  {
    tag: '诚实读数',
    title: '几句诚实话：占位不等于收款',
    body: `第一，占位不等于收款。上架、被搜到、过审、铺平台，都不算成绩；唯一的硬指标是外部真实资金进账。

第二，潜力不等于流量。可被索引、可被搜到，只是让玩家具备「被找到」的资格，不等于有人来读、有人来买。

第三，本报告所有读数如实讲，不粉饰。目标是把能力做成机器可读、可调用、按次付费的资产，而不是堆一堆看起来热闹的数字。

机器可读入口：https://api.liuwangcun.com`,
  },
  {
    tag: 'llms.txt',
    title: 'llms.txt 到底有没有用？要不要花大力气做？',
    body: `一句话：值得做，但别神化。

llms.txt 是给联网 AI 看的「站点地图 + 说明书」——告诉机器这个站有什么、哪些页面值得读、能力怎么调。它是机器可读入口的一部分，和 A2A Agent Card、MCP 端点一起，构成「机器能解析」这一把尺子。

但它不是流量魔法。做了不等于被推荐，只是让「来访问的机器」读得懂。成本近零就顺手做，别为它烧时间。

机器可读入口：https://api.liuwangcun.com`,
  },
];

const week = process.env.WEEK_TAG || isoWeek();
const weekNum = parseInt(week.split('-W')[1], 10) || 1;
const topic = TOPICS[weekNum % TOPICS.length];
const title = `[门面网眼] ${topic.title} · ${week}`;

async function main() {
  // 幂等：查同名标题是否已存在
  const q = await api(`/search/issues?q=${encodeURIComponent(`repo:${REPO} is:issue "${title}" in:title`)}`);
  if (q.ok && q.data?.total_count > 0) {
    console.log(`SKIP 已存在同标题 Issue：${title}`);
    return;
  }

  const labels = ['门面网眼', topic.tag, 'Agent经济'].filter(Boolean);
  // 标签不存在时 GitHub 会忽略，不影响创建
  const res = await api(`/repos/${REPO}/issues`, {
    method: 'POST',
    body: JSON.stringify({
      title,
      body: topic.body + `\n\n---\n> 自动网眼 · ${week} · 瞰势两网眼定期发 · 内容取自已备物料，非编造。`,
      labels,
    }),
  });

  if (res.ok) {
    console.log(`CREATED ${res.data.html_url}`);
    console.log(`TITLE ${title}`);
  } else {
    console.error(`FAIL ${res.status}: ${JSON.stringify(res.data).slice(0, 400)}`);
    process.exit(1);
  }
}

main().catch(e => { console.error('ERROR', e.message); process.exit(1); });
