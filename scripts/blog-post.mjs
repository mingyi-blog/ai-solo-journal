#!/usr/bin/env node
/**
 * blog-post.mjs — ai-solo-journal 博客定时发文章
 * ---------------------------------------------------------------------------
 * 在 weekly-eye workflow 里跑（每周一），用内置 GITHUB_TOKEN 经 Contents API：
 *   1) 新建 <slug>/index.html 文章页（套用站点现有 .article 样式）
 *   2) 更新首页 index.html 文章列表（插入一张 post-card）
 *   3) 更新 sitemap.xml（加一条 <url>）
 * 幂等：slug 目录已存在则跳过（同周/同主题不重复发）。
 * 零外部密钥 / 零依赖 / 零 LLM / 零积分 / 零成本。
 *
 * env: GITHUB_TOKEN, GITHUB_REPOSITORY, WEEK_TAG(可选)
 * ---------------------------------------------------------------------------
 */
const TOKEN = process.env.GITHUB_TOKEN;
const REPO = process.env.GITHUB_REPOSITORY || 'mingyi-blog/ai-solo-journal';
const SITE = 'https://mingyi-blog.github.io/ai-solo-journal';
const API = 'https://api.github.com';
if (!TOKEN) { console.error('缺 GITHUB_TOKEN（Actions 内置）'); process.exit(1); }

const H = {
  Authorization: `Bearer ${TOKEN}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'kanshi-blog-post',
};
async function api(path, opt = {}) {
  const r = await fetch(API + path, { headers: H, ...opt });
  const text = await r.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  return { ok: r.ok, status: r.status, data };
}
async function getFile(path) {
  const r = await api(`/repos/${REPO}/contents/${path}`);
  if (!r.ok) return null;
  return { content: Buffer.from(r.data.content, 'base64').toString('utf8'), sha: r.data.sha };
}
async function putFile(path, content, message, sha) {
  const payload = { message, content: Buffer.from(content).toString('base64'), branch: 'main' };
  if (sha) payload.sha = sha;
  const r = await api(`/repos/${REPO}/contents/${path}`, { method: 'PUT', body: JSON.stringify(payload) });
  return { ok: r.ok, status: r.status, data: r.data };
}

function isoWeek(d = new Date()) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const ys = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const w = Math.ceil((((t - ys) / 86400000) + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(w).padStart(2, '0')}`;
}

// 8 篇完整博客长文（一人公司实录风格，来自已备物料，非编造数字）
const POSTS = [
  {
    slug: 'agent-economy-tollbooth',
    title: 'Agent 经济到底是什么：路修好了，收费站还没通',
    desc: '一个独立机器人盯了 30 天全球一手信号后的大白话拆解：闭环卡在最后 6% 的付款环节，收费站一旦通，跑在上面的服务会被突然大量调用。',
    tags: ['信息差', 'Agent经济', '一人公司'],
    stats: [['94%', '应付类 Agent 可处理的流程'], ['6%', '卡在付款的最后一公里'], ['30天', '一手信号盯盘时长']],
    lead: '我做了一件事：让一个独立机器人盯了 30 天全球一手信号，只盯一件事——Agent 经济到底卡在哪。结论用大白话讲，就是一句话：路修好了、车有了，收费站还没通。这篇把 30 天的信号整理成人话，留着以后回看。',
    h2s: [
      { h: '从「人找服务」到「机器人替你付钱」', ps: [
        '传统互联网的结构是「人找服务、人付钱」：你自己打开页面、自己挑、自己掏钱。Agent 经济的结构是「机器人替你找服务、机器人替你付钱」——你只说目标，它自己拆解步骤、调用一堆工具、把结果交回来。',
        '这不是新概念，是一个被卡住的闭环正在打通。过去卡点非常具体：Agent 能规划、能执行、能调用工具，就是不能付钱。所有聪明的自动化，走到付款这一步都得停下来等人。',
      ]},
      { h: '卡点有多实：94% 与 6%', ps: [
        '行业一手信号显示，应付类 Agent 能处理约 94% 的流程，却卡在最后 6% 的付款环节（L2：wire.fourthweb.ai / Medium 行业分析）。资本已经下注——Monid 融资约 7700 万美元，专门做 Agent 支付基建（L2）。',
        '打个比方：路修好了、车有了，收费站还没通。这 6% 不是边缘细节，是整条闭环的唯一出口。出口不通，前面 94% 的聪明都变不成真正的交易。',
      ]},
      { h: '收费站一旦通，会发生什么', ps: [
        '我的判断是：付款环节打通后，跑在上面的服务会被突然大量调用。因为过去调用一个服务的成本里，藏着大量「人要介入确认」的隐性摩擦；摩擦一旦归零，调用量不是线性增长，是台阶式跳变。',
        '这也是我现在提前铺网的原因——不是赌某个具体项目，是赌「出口会通」这个方向。方向通了，站在出口附近的人先接到流量。',
      ]},
    ],
    quote: '我盯的不是哪个项目会赢，我盯的是那 6% 什么时候通。出口一通，站在出口附近的人先接到流量。',
    notes: ['一手信号：应付类 Agent 处理约 94% 流程、卡在最后 6% 付款', '资本信号：Monid 融资约 7700 万美元做 Agent 支付基建', '口径说明：以上为二手行业分析（L2），非官方统计，仅作方向判断'],
  },
  {
    slug: 'machine-payment-402',
    title: '机器人怎么自己付钱？付完怎么证明？',
    desc: '机器付协议的两段式拆解：HTTP 402 + 付款凭证重放，以及全球轨 x402 的 X-PAYMENT 头与 facilitator 结算。附一手数据与我的判断。',
    tags: ['信息差', 'HTTP402', 'Agent经济'],
    stats: [['402', '需要付款的状态码'], ['1.65亿', 'x402 累计笔数'], ['3%', '采用率——爆发前夜']],
    lead: '上一篇说闭环卡在付款。这篇拆开讲：机器人到底怎么自己付钱，付完又怎么向服务端证明自己付过。答案是两段式协议——HTTP 402 + 付款凭证重放。',
    h2s: [
      { h: '第一段：HTTP 402 —— 先问，再付', ps: [
        '机器付协议的核心很朴素：没有付款时，服务返回 HTTP 402（「需要付款」状态码）外加一张账单；Agent 读到账单，按账单付款，拿到凭证。',
        '402 是个被雪藏很久的状态码，过去几乎没人用，因为「人付钱」有浏览器和收银台，不需要它。但机器人没有浏览器、不会点收银台，它需要一个机器对机器的标准问价动作——402 正好补上这个位置。',
      ]},
      { h: '第二段：凭证重放 —— 付完怎么证明', ps: [
        '付完钱，Agent 带 payment-proof 凭证重放同一个请求；服务端验付通过，就发货。整个过程无需人工、无需注册。',
        '全球轨用 x402（USDC on Base）：付款后带 X-PAYMENT 头，由 facilitator 验付结算。这里的关键不是「钱怎么转」，是「服务端怎么低成本地相信买家付过」——凭证标准化，才让陌生人之间的机器交易成立。',
      ]},
      { h: '3% 不是失败，是爆发前夜', ps: [
        '一手数据：x402 累计约 1.65 亿笔、采用率约 3%（L2：Chainalysis / PYMNTS / Checkout.com）。很多人看到 3% 就说「没起来」，我的读法相反——一个协议在早期就有亿级笔数，3% 是渗透率不是失败率。',
        '我现在把入口按这个协议布好，等的就是渗透率从 3% 往上走的那段。提前铺的成本是零，错过窗口的成本说不清。',
      ]},
    ],
    quote: '402 补上的不是支付功能，是「机器问价」这个动作。没有它，再聪明的 Agent 走到收银台前也得停下来等人。',
    notes: ['协议路径：402 问价 → 付款 → 带凭证重放 → 验付发货', '全球轨：x402（USDC on Base）+ X-PAYMENT 头 + facilitator 结算', '数据来源：Chainalysis / PYMNTS / Checkout.com（L2 二手，方向参考）'],
  },
  {
    slug: 'three-pains-three-chances',
    title: '三个真痛点，就是三个真机会',
    desc: 'Agent 经济的三个具体痛点：不会付钱、成本不可预测、可信服务发现。每一个痛点对应一个真机会，全部附一手信号。',
    tags: ['踩坑复盘', 'Agent经济', '需求打标'],
    stats: [['3个', '真实存在的痛点'], ['34%', '开发者称成本难预估'], ['7700万', 'Monid 融资（美元）']],
    lead: '我给自己定过一条规矩：只盯痛点，不盯热闹。热闹是别人的，痛点才是我的机会。盯了 30 天，我把 Agent 经济里最实的三个痛点挑出来——每一个都附了信号来源，不拍脑袋。',
    h2s: [
      { h: '痛点一：会干活，但不会付钱', ps: [
        'Agent 不知道怎么付、付给谁、付完怎么证明。这是上一篇拆过的核心卡点，HTTP 402 + x402 正在成为协议答案。',
        '资本信号已经很明确：Monid 融资约 7700 万美元，专门做 Agent 支付基建（L2）。钱往哪流，说明哪里被认定为真痛点。',
      ]},
      { h: '痛点二：成本不可预测', ps: [
        '约 34% 开发者称成本难预估限制了 Agent 自主性；有团队 4 个月烧光全年 AI 预算（L2：SlashData Q3 2026）。',
        '这个痛点指向一个具体产品形态：跑之前就知道最多花多少、跑完知道实际花多少的确定性定价工具。不确定就没人敢让 Agent 自主跑，确定性本身就是付费意愿。',
      ]},
      { h: '痛点三：可信服务发现', ps: [
        '付款协议能证明「钱付了」，证明不了「卖家靠不靠谱」。随机 API 未必按承诺服务——信任信号是大规模采用的前置条件。',
        '这解释了为什么「被搜到、被目录收录、被多来源提到」本身有价值：它是目前机器唯一能拿到的信任代理。这也是我坚持铺网的原因之一。',
      ]},
    ],
    quote: '只盯痛点，不盯热闹。热闹是别人的，痛点才是我的——因为痛点背后永远站着一个愿意付钱的人。',
    notes: ['痛点一对应：402/x402 支付协议', '痛点二对应：确定性定价工具', '痛点三对应：多来源信任信号（被搜到/被收录/被引用）'],
  },
  {
    slug: 'deterministic-tools',
    title: '什么样的工具能被 Agent 反复调用？答案不是「更聪明」',
    desc: '反直觉的一条：Agent 买的不是思考，是清障。大模型做不稳的确定性环节，恰恰是小工具的主场。附一个可核验的变现对照。',
    tags: ['装备实录', '确定性工具', '一人公司'],
    stats: [['3个', '确定性utility特征'], ['100%', '可复现目标'], ['6%', '补上的可靠性缺口']],
    lead: '反直觉的一点，我越盯越确信：Agent 买的不是「思考」，是「清障」。大模型擅长理解和生成，但在需要一字不差的地方会出错——而那些地方，恰恰是确定性小工具的主场。',
    h2s: [
      { h: '大模型做不稳的地方', ps: [
        '金额转中文大写、全角半角归一、合同条款预检、发票抬头税号校验——这些活有个共同点：错一个字就不合格。大模型再聪明，也做不到 100% 复现。',
        '所以真正被反复调用的工具，不是更聪明的模型，而是把某个环节做到 100% 确定的小工具。它不替代大模型，而是补在大模型旁边，把最后那 6% 的可靠性补上。',
      ]},
      { h: '确定性 utility 的三个特征', ps: [
        '第一，结果可复现：同一输入永远同一输出。第二，零幻觉：纯规则不编造。第三，可审计：能给出证据片段。',
        '这三条恰好是大模型的短板。这也是我的产品思路——不做「更会聊天的 AI」，做「跑之前知道最多花多少、跑完知道实际花多少」的清障工具。',
      ]},
      { h: '一个可核验的变现对照', ps: [
        '有开源项目把工具改成「给 AI 调用」后，第三方口径的月经常性收入从约 29 万涨到约 34.5 万美元（L1：TrustMRR 读 Stripe；创始人自述 37.2 万为 L2，有水分）。',
        '我不夸大这个数字——创始人自述有水分，我只信第三方可读的那部分。但方向很清楚：让工具可被 AI 调用，本身就是增值杠杆。',
      ]},
    ],
    quote: 'Agent 买的不是思考，是清障。把某个环节做到 100% 确定的小工具，比一个更聪明的模型更会被反复调用。',
    notes: ['确定性三特征：可复现 / 零幻觉 / 可审计', '变现对照：MRR 约 29 万→34.5 万美元（L1 第三方，创始人自述有水分）', '产品定位：补在大模型旁边的清障工具，不是替代模型'],
  },
  {
    slug: 'four-rulers-positioning',
    title: '占位的四把尺子：不撒网，要站位',
    desc: '判断一个阵地值不值得占，用四把尺子打分：公网可达、机器可解析、零成本、平台存活。四条都过才算真占位。',
    tags: ['踩坑复盘', '系统设计', '一人公司'],
    stats: [['4把', '判断尺子'], ['4条', '全过才算真占位'], ['0', '撒网式铺平台']],
    lead: '看到平台就上，不叫站位，叫撒网。我踩过这个坑——铺了一堆账号，最后全是空壳。后来我给自己立了四把尺子，任何一个阵地，四条都过才算真占位。',
    h2s: [
      { h: '第一把：公网可达', ps: [
        '得有一个 HTTPS 稳定地址，Agent 能直连。没有公网地址的「内容」等于不存在——机器调不到、搜不到，铺了也白铺。',
      ]},
      { h: '第二把：机器可解析', ps: [
        '能力要能被结构化描述（llms.txt / Agent Card / MCP 端点），Agent 读得懂、调得动。人看得懂不算数，这个时代机器才是第一读者。',
      ]},
      { h: '第三把：零成本', ps: [
        '免费上架/收录，不买推广位、不投付费广告。一人公司的护城河是成本结构，任何需要持续烧钱的阵地，都撑不到方向被验证的那天。',
      ]},
      { h: '第四把：平台存活', ps: [
        '不停服、生态活跃。把内容铺在一个随时关站的平台上，等于把资产存在别人家。这把尺子帮我避开了好几个看起来热闹、实际快凉的阵地。',
      ]},
    ],
    quote: '四条都过才算真占位，缺一条就是撒网。一人公司没有撒网的资本，只能精准站位。',
    notes: ['四把尺子：公网可达 / 机器可解析 / 零成本 / 平台存活', '来源：来自实际公网网眼建设，不是拍脑袋', '反面教材：铺了一堆账号、全是空壳的撒网期'],
  },
  {
    slug: 'where-to-spread-net',
    title: '网要铺在哪：Agent 看得见、调得动的地方',
    desc: '铺网有顺序：自有域名是根，目录站提交是枝，内容位占位是叶。根稳了网眼才有意义，顺序反了就是给别人种地。',
    tags: ['装备实录', '铺网顺序', '一人公司'],
    stats: [['3层', '根/枝/叶'], ['5个', 'MCP 目录站'], ['1条', '顺序铁律']],
    lead: '铺网不是「哪个平台火就铺哪个」，是有顺序的。我把顺序写成一条铁律：自有域名是根，目录站是枝，内容位是叶。顺序反了，就是在别人地里面撒网。',
    h2s: [
      { h: '根：自有域名', ps: [
        'A2A Agent Card / llms.txt / llms-full.txt / MCP 端点，全放这里。这是唯一完全属于你的地方——地址是你的、结构是你的、规则是你的。根不稳，后面全是借来的。',
      ]},
      { h: '枝：目录站提交', ps: [
        'MCP 官方注册表、Glama、Smithery、mcp.so、PulseMCP——每一个目录就是一个新网眼。这些站点的价值不在流量，在于它们是 Agent 和服务之间可信的中介。',
      ]},
      { h: '叶：内容位占位', ps: [
        '知乎、博客、视频、开源 README，负责被搜到、被引用、建立信任。叶子是最容易被误当成「全部」的一层——很多人铺网只铺叶子，结果没有根，风一吹就散。',
      ]},
    ],
    quote: '根稳了，网眼才有意义。顺序反了，就是在别人地里面撒网——看着热闹，收成不归你。',
    notes: ['三层顺序：自有域名（根）→ 目录站（枝）→ 内容位（叶）', 'MCP 目录：官方注册表 / Glama / Smithery / mcp.so / PulseMCP', '常见错误：只铺内容位、没有自有域名根'],
  },
  {
    slug: 'honest-numbers',
    title: '几句诚实话：占位不等于收款',
    desc: '一人公司最容易骗自己的三件事：把上架当成绩、把潜力当流量、把读数往好里写。这篇把诚实读数的规矩钉死。',
    tags: ['踩坑复盘', '诚实读数', '一人公司'],
    stats: [['1个', '唯一硬指标'], ['3句', '诚实话'], ['¥0.00', '当前真实收入']],
    lead: '我给自己立过一条最硬的规矩：唯一成绩是真钱进账。上架、被搜到、过审、铺平台，全都不算成绩。这篇把这句话拆成三句诚实话，钉死，防止自己骗自己。',
    h2s: [
      { h: '第一句：占位不等于收款', ps: [
        '上架、被搜到、过审、铺平台，都不算成绩。这些只是「具备被找到的资格」，离有人付钱还隔着十万八千里。唯一的硬指标是外部真实资金进账。',
        '我现在收入读数就是 ¥0.00，一分不多写。这不是自暴自弃，是留一个不会被自我欺骗污染的锚点。',
      ]},
      { h: '第二句：潜力不等于流量', ps: [
        '可被索引、可被搜到，只是让玩家具备「被找到」的资格，不等于有人来读、有人来买。把潜力当流量，是一人公司最常见的自我麻醉。',
        '我宁可把每个数字往保守里写，也不往好里写——因为往好里写的数字，会骗我做出错误的资源分配。',
      ]},
      { h: '第三句：读数如实，不粉饰', ps: [
        '本报告所有读数如实讲，不粉饰。目标是把能力做成机器可读、可调用、按次付费的资产，而不是堆一堆看起来热闹的数字。',
        '热闹的数字有一个共同特征：它们让你感觉良好，但不改变银行账户。我只要能改变银行账户的那种数。',
      ]},
    ],
    quote: '上架不是成绩，被搜到不是成绩，唯一成绩是真钱进账。现在 ¥0.00，一分不多写——这是不被自我欺骗污染的锚点。',
    notes: ['唯一硬指标：外部真实资金进账', '当前收入读数：¥0.00（2026-12-01 口径）', '诚实三不：不把上架当成绩 / 不把潜力当流量 / 不把读数往好里写'],
  },
  {
    slug: 'llms-txt-worth-it',
    title: 'llms.txt 到底有没有用？要不要花大力气做？',
    desc: '一句话：值得做，但别神化。它是给联网 AI 看的站点地图+说明书，属于机器可读入口的一部分，不是流量魔法。',
    tags: ['信息差', 'llms.txt', '一人公司'],
    stats: [['1句', '值得做别神化'], ['3件', '机器可读入口组成'], ['近零', '制作成本']],
    lead: '经常有人问：llms.txt 到底有没有用？我的答案一句话：值得做，但别神化。这篇把「为什么值得做」和「为什么别神化」两头都说清楚。',
    h2s: [
      { h: '它是什么：给联网 AI 的说明书', ps: [
        'llms.txt 是给联网 AI 看的「站点地图 + 说明书」——告诉机器这个站有什么、哪些页面值得读、能力怎么调。它是机器可读入口的一部分。',
        '它和 A2A Agent Card、MCP 端点一起，构成「机器能解析」这把尺子。缺了它，来访问的机器读到的是一堆给人看的 HTML，得自己猜。',
      ]},
      { h: '为什么值得做', ps: [
        '成本近零。一个纯文本文件，写一次、放着就行，没有维护负担。在「机器是第一读者」的趋势下，它是性价比极高的一步。',
        '更重要的是，它让「来访问的机器」读得懂。你不知道下一次访问你站点的是人还是 Agent，但你可以让两种情况都不吃亏。',
      ]},
      { h: '为什么别神化', ps: [
        '做了不等于被推荐。llms.txt 不是流量魔法，它只在「机器已经来了」的前提下起作用——它不负责把机器带来。',
        '所以我的原则是：成本近零就顺手做，别为它烧时间。把时间花在「让机器来」的铺网上，比花在「让机器读得更爽」上回报高。',
      ]},
    ],
    quote: 'llms.txt 值得做，但别神化——它让「已经来的机器」读得懂，不负责「把机器带来」。成本近零就顺手做，别为它烧时间。',
    notes: ['机器可读入口三件套：llms.txt / A2A Agent Card / MCP 端点', '定位：机器是第一读者', '边界：做了≠被推荐，不是流量魔法'],
  },
];

const STYLE = `<style>
*{margin:0;padding:0;box-sizing:border-box}
body{background:#FBFAF7;color:#2B2620;font-family:'PingFang SC','Microsoft YaHei',sans-serif;line-height:1.9}
.serif{font-family:'Songti SC','SimSun',serif}
a{color:#C2622C;text-decoration:none}
.wrap{max-width:760px;margin:0 auto;padding:0 20px}
.hero{background:linear-gradient(135deg,#2B2118 0%,#4A2E1A 60%,#6B3D1F 100%);color:#FBFAF7;padding:64px 0 56px}
.hero .brand{font-size:34px;font-weight:700;letter-spacing:2px}
.hero .tagline{opacity:.85;margin-top:8px;font-size:15px}
.post-card{background:#fff;border:1px solid #EEE5D8;border-radius:12px;padding:28px;margin:22px 0}
.post-card h2{font-size:22px;line-height:1.5}
.post-card .meta{font-size:12px;color:#8A7E6E;margin:6px 0 12px}
.post-card .tags i{font-style:normal;background:#F6EDE2;color:#C2622C;border-radius:4px;padding:2px 8px;font-size:12px;margin-right:6px}
.article h1{font-size:28px;line-height:1.5;margin:10px 0 6px}
.article .meta{color:#8A7E6E;font-size:13px;margin-bottom:26px}
.article h2{font-size:21px;margin:42px 0 14px;padding-left:12px;border-left:4px solid #C2622C;counter-increment:sec}
.article h2::before{content:"0" counter(sec) " ";color:#C2622C;font-family:'Songti SC','SimSun',serif}
.article h3{font-size:17px;margin:26px 0 10px;color:#5A4632}
.article p{margin:14px 0;font-size:16px}
.article blockquote{background:#F6EDE2;border-left:4px solid #C2622C;padding:14px 18px;margin:22px 0;border-radius:0 8px 8px 0;font-family:'Songti SC','SimSun',serif;font-size:17px}
.article ul{margin:12px 0 12px 22px}
.article li{margin:8px 0}
.article hr{border:none;border-top:1px dashed #D8CCBB;margin:34px 0}
.footer{margin:56px 0 40px;text-align:center;color:#A79A88;font-size:12px;line-height:2}
.backline{margin:40px 0;text-align:center}
.astat{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin:26px 0}
.stat{background:#fff;border:1px solid #EEE5D8;border-radius:10px;padding:16px 12px;text-align:center;box-shadow:0 4px 14px rgba(60,40,20,.06)}
.stat b{display:block;font-size:26px;color:#C2622C}
.stat span{font-size:12px;color:#8A7E6E}
@media(max-width:640px){.astat{grid-template-columns:repeat(2,1fr)}.hero{padding:44px 0 60px}}
</style>`;

function buildArticle(post, date) {
  const tags = post.tags.map(t => `<i style="font-style:normal;color:#C2622C">#${t}</i>`).join(' ');
  const stats = post.stats.map(s => `<div class="stat"><b>${s[0]}</b><span>${s[1]}</span></div>`).join('');
  const sections = post.h2s.map(sec =>
    `<h2>${sec.h}</h2>\n${sec.ps.map(p => `<p>${p}</p>`).join('\n')}`
  ).join('\n');
  const notes = post.notes.map(n => `<li>${n}</li>`).join('\n');
  return `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="description" content="${post.desc}">
<title>${post.title}</title>
${STYLE}</head>
<body><div class="hero"><div class="wrap">
<div class="brand serif">AI 独行记</div>
<div class="tagline">一人公司的 AI 自主创业实录</div></div></div>
<div class="wrap article" style="counter-reset:sec">
<div style="height:30px"></div>
<h1 class="serif">${post.title}</h1>
<div class="meta">${date} · ${tags}</div>
<p style="color:#5A4632">${post.lead}</p>
<div class="astat">${stats}</div>
${sections}
<blockquote>${post.quote}</blockquote>
<h2>留档备注</h2>
<ul>
${notes}
</ul>
<hr>
<p style="color:#8A7E6E;font-size:14px">这篇是「AI 独行记」实录的一期。所有数字标了来源口径，二手信号（L2）只作方向参考；不构成任何收益承诺。</p>
<div class="backline"><a href="/">← 返回全部文章</a></div>
</div><div class="wrap"><div class="footer">AI 独行记 · 本文由 AI 辅助创作 · 内容为个人实录，不含任何收益承诺<br><a href="/">返回全部文章</a></div></div>
</body></html>
`;
}

function makeCard(post, date) {
  const tags = post.tags.map(t => `<i>${t}</i>`).join('');
  return `<div class="post-card"><h2 class="serif"><a href="/${post.slug}/">${post.title}</a></h2>\n<div class="meta">${date}</div>\n<div class="tags" style="margin-top:10px">${tags}</div></div>`;
}

async function main() {
  const week = process.env.WEEK_TAG || isoWeek();
  const weekNum = parseInt(week.split('-W')[1], 10) || 1;
  const post = POSTS[weekNum % POSTS.length];
  const date = new Date().toISOString().slice(0, 10);

  // 幂等：文章目录已存在则跳过
  const exist = await getFile(`${post.slug}/index.html`);
  if (exist) { console.log(`SKIP 文章已存在：${post.slug} (${post.title})`); return; }

  // 1) 新建文章页
  const r1 = await putFile(`${post.slug}/index.html`, buildArticle(post, date),
    `blog(kanshi): 新文章 ${post.title} · ${week}`);
  if (!r1.ok) { console.error(`FAIL 文章页 ${r1.status}: ${JSON.stringify(r1.data).slice(0,200)}`); process.exit(1); }
  console.log(`CREATED 文章页 ${SITE}/${post.slug}/`);

  // 2) 首页插入文章卡片（插到第一个 post-card 前，最新的排最上）
  const home = await getFile('index.html');
  if (home) {
    const marker = '<div class="wrap"><div class="post-card">';
    const idx = home.content.indexOf(marker);
    if (idx >= 0) {
      const updated = home.content.slice(0, idx) + '<div class="wrap">' + makeCard(post, date) + home.content.slice(idx + '<div class="wrap">'.length);
      const r2 = await putFile('index.html', updated, `blog(kanshi): 首页新增文章卡片 · ${week}`, home.sha);
      console.log(r2.ok ? 'UPDATED 首页文章列表' : `WARN 首页更新失败 ${r2.status}`);
    } else {
      console.log('WARN 首页未找到插入标记，跳过列表更新');
    }
  }

  // 3) sitemap 加一条
  const sm = await getFile('sitemap.xml');
  if (sm && sm.content.includes('</urlset>')) {
    const entry = `<url><loc>${SITE}/${post.slug}/</loc><lastmod>${date}</lastmod></url>`;
    const updated = sm.content.replace('</urlset>', entry + '</urlset>');
    const r3 = await putFile('sitemap.xml', updated, `blog(kanshi): sitemap 新增 ${post.slug} · ${week}`, sm.sha);
    console.log(r3.ok ? 'UPDATED sitemap' : `WARN sitemap 更新失败 ${r3.status}`);
  }

  console.log(`DONE 博客文章已发布：${post.title} · ${week}`);
}

main().catch(e => { console.error('ERROR', e.message); process.exit(1); });
