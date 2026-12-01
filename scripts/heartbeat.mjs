#!/usr/bin/env node
/**
 * heartbeat.mjs — 定时保活心跳（防 GitHub 公开仓库 60 天无活动停摆）
 * ---------------------------------------------------------------------------
 * GitHub 规则：公开仓库连续 60 天无任何 commit/push，schedule 工作流会被自动停用。
 * 本脚本在 weekly-eye workflow 每次运行时被调用，通过 Contents API 更新一个心跳
 * 文件（内容含时间戳+周序号+累计次数，每次必变 → 产生真实 commit），
 * 使仓库永远处于"有活动"状态，60 天停用规则永不触发。
 *
 * 零外部密钥 / 零依赖 / 零 LLM / 零积分。用 Actions 内置 GITHUB_TOKEN（contents: write）。
 * 用 GITHUB_TOKEN 产生的 push 不会触发其它 workflow（GitHub 防递归），无循环风险。
 *
 * env（Actions 自动注入）：
 *   GITHUB_TOKEN       内置令牌
 *   GITHUB_REPOSITORY  owner/repo
 *   WEEK_TAG           可选 ISO 周序号
 * ---------------------------------------------------------------------------
 */
const TOKEN = process.env.GITHUB_TOKEN;
const REPO = process.env.GITHUB_REPOSITORY || 'mingyi-blog/ai-solo-journal';
const API = 'https://api.github.com';
const FILE = 'kanshi-heartbeat.json';

if (!TOKEN) { console.error('缺 GITHUB_TOKEN（Actions 内置）'); process.exit(1); }

const H = {
  Authorization: `Bearer ${TOKEN}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'kanshi-heartbeat',
};
async function api(path, opt = {}) {
  const r = await fetch(API + path, { headers: H, ...opt });
  const text = await r.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  return { ok: r.ok, status: r.status, data };
}

function isoWeek(d = new Date()) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const ys = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const w = Math.ceil((((t - ys) / 86400000) + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(w).padStart(2, '0')}`;
}

async function main() {
  const week = process.env.WEEK_TAG || isoWeek();
  const now = new Date().toISOString();

  // 读旧值累计次数（不存在则视为首次）
  const cur = await api(`/repos/${REPO}/contents/${FILE}`);
  let count = 0;
  if (cur.ok && cur.data?.content) {
    try {
      const old = JSON.parse(Buffer.from(cur.data.content, 'base64').toString('utf8'));
      count = Number(old.count) || 0;
    } catch { /* 旧文件格式异常则从头计 */ }
  }
  count += 1;

  const body = {
    purpose: 'GitHub 公开仓库 60 天无活动会停用 schedule 工作流；本文件每周自动更新，产生真实 commit 保活。',
    lastBeat: now,
    week,
    count,
    asset: '瞰势·两网眼定期发',
  };
  const payload = {
    message: `chore(kanshi): 保活心跳 ${week} #${count}`,
    content: Buffer.from(JSON.stringify(body, null, 2) + '\n').toString('base64'),
  };
  if (cur.ok && cur.data?.sha) payload.sha = cur.data.sha;

  const put = await api(`/repos/${REPO}/contents/${FILE}`, {
    method: 'PUT', body: JSON.stringify(payload),
  });
  if (!put.ok) {
    console.error(`HEARTBEAT FAIL ${put.status}: ${JSON.stringify(put.data).slice(0, 300)}`);
    process.exit(1);
  }
  console.log(`HEARTBEAT OK ${week} #${count} ${now} → ${put.data.content?.html_url || 'committed'}`);
}

main().catch(e => { console.error('ERROR', e.message); process.exit(1); });
