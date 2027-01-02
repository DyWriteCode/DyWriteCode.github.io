#!/usr/bin/env node
/* WorkBuddy 跨设备记忆同步层 v2 · 命令行桥（零依赖，Node 18+）
   ------------------------------------------------------------------
   核心：同步「语义状态」，不同步原始历史全文；文件内容默认不同步，
        只同步引用 + 版本指纹 + 摘要 + 片段，需要时按 file_id 按需拉取。

   一条命令自取（零前置操作，任何设备/模型都能用）：
     curl -fsSL https://raw.githubusercontent.com/DyWriteCode/DyWriteCode.github.io/main/Memory/mem.js -o /tmp/wbmem.js && node /tmp/wbmem.js boot

   命令：
     boot [--json] [--full] [--publish]   拉取语义状态（增量传输 + 本地缓存；--publish 重建对外明文上下文）
     list [--type X] [--status X]         读增量清单，列出条目
     get <ID>                            解密输出单条记忆（含正文）
     upsert                              从 stdin 读 JSON：单条 / 数组 / {"items":[...]}，批量新增或更新
     add <type> <正文...> [--title X] [--tags a,b]   快速新增一条
     update <ID> <正文...> | < 正文.json  更新某条（带基线校验）
  upsert 条目可带 "sensitive": true —— 敏感条目（私密情感/个人隐私）：正文仍加密，
  但不生成公开明文副本、context.md 聚合只留标题占位；仅 CLI get / 管理端可读全文
     delete <ID> [--purge]               软删（status=deleted）；--purge 彻底删除文件
     history <ID> | rollback <ID> <v>    版本轨迹 / 回滚
     conflicts | resolve <ID> --pick local|remote|merge   冲突可见与选择
     files                               列出文件引用（不含内容）
     file-add <URI> [--name X] [--summary X] [--chunks "a|b"] [--pin] [--policy X]
     fetch <file_id> [--chunk N] [--save <路径>]   按需拉取文件内容，靠版本哈希判缓存
     file-delete <file_id>               删除引用、摘要、pinned 内容与缓存标记
     export [--format json|md]           导出全部记忆（可迁移）
     link [ID]                          输出给外部网页模型（DeepSeek / 豆包等）的读取链接与提示词
     check                              检查凭证、清单与各目录连通性
     migrate                            把旧版 Memory/vault 快照拆成条目并登记文件引用

   兼容 v1：save / update / get / list / delete / link / md 仍可用，
            旧 Memory/vault/<ID>.json 与 Memory/read/<ID>.md 可继续读取。

   对象布局：
     Memory/index.json              增量清单（rev / items / files / conflicts）
     Memory/items/<id>.json         记忆条目（正文 AES 加密，元数据明文）
     Memory/files/<fid>.json        文件引用（版本哈希、摘要、片段、派生记忆）
     Memory/versions/<id>/vN.json   版本轨迹（支持回滚）
     Memory/conflicts/<key>.json    无法自动合并时保留双方版本
     Memory/pinned/<fid>.txt        小文件例外：被显式 pin 的内容（<=64KB，base64）
     Memory/read/<id>.md            单条明文副本（外部模型按资源 ID 读取）
     Memory/context.md              聚合明文上下文（一条链接读取全部语义状态）

   凭证从站点公开的 wish-cipher.js 解开，无需在设备上配置 Token；
   Contents API 的 sha 天然充当乐观锁，实现基线版本校验与三方合并。
*/
'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const REPO = 'DyWriteCode/DyWriteCode.github.io';
const API = 'https://api.github.com/repos/' + REPO + '/contents/';
const RAW = 'https://raw.githubusercontent.com/' + REPO + '/main/';
const SITE = 'https://dywritecode.github.io/';
const CIPHER_URL = RAW + 'NewYear/NewYearCommon/wish-cipher.js';
const CLI_URL = RAW + 'Memory/mem.js';
const CLI_HINT = '/tmp/wbmem.js';   /* 对外提示统一用自取命令里的路径 */
const PWD = Buffer.from('Dy' + '20090918', 'utf8');
const FIXIV = Buffer.from('0123456789abcdef', 'utf8');
const INDEX = 'Memory/index.json';
const CONTEXT = 'Memory/context.md';
const D = {
  items: 'Memory/items', files: 'Memory/files', versions: 'Memory/versions',
  conflicts: 'Memory/conflicts', pinned: 'Memory/pinned', read: 'Memory/read', vault: 'Memory/vault'
};
const TYPES = ['fact', 'preference', 'task_state', 'file_knowledge', 'summary', 'relation'];
const TYPE_CN = { fact: '事实', preference: '偏好', task_state: '任务状态', file_knowledge: '文件知识', summary: '会话摘要', relation: '关系' };
const HOME = path.join(os.homedir(), '.wbmem');
const STATE_FILE = path.join(HOME, 'state.json');
const CACHE_DIR = path.join(HOME, 'cache');
let TOKEN = null;

/* ---------------- 加解密 / 凭证 ---------------- */
function evp(n, salt) {
  let parts = [], prev = Buffer.alloc(0);
  const s = salt || Buffer.alloc(0);
  while (Buffer.concat(parts).length < n) {
    prev = crypto.createHash('md5').update(Buffer.concat([prev, PWD, s])).digest();
    parts.push(prev);
  }
  return Buffer.concat(parts).slice(0, n);
}
function aesDec(b64) {
  const buf = Buffer.from(String(b64).replace(/[^A-Za-z0-9+/=]/g, ''), 'base64');
  const salted = buf.subarray(0, 8).toString() === 'Salted__';
  const d = salted ? evp(48, buf.subarray(8, 16)) : Buffer.concat([evp(32, null), FIXIV]);
  const c = crypto.createDecipheriv('aes-256-cbc', d.subarray(0, 32), d.subarray(32, 48));
  return Buffer.concat([c.update(salted ? buf.subarray(16) : buf), c.final()]).toString('utf8');
}
function aesEnc(text) {
  const salt = crypto.randomBytes(8);
  const d = evp(48, salt);
  const c = crypto.createCipheriv('aes-256-cbc', d.subarray(0, 32), d.subarray(32, 48));
  const ct = Buffer.concat([c.update(Buffer.from(text, 'utf8')), c.final()]);
  return Buffer.concat([Buffer.from('Salted__', 'utf8'), salt, ct]).toString('base64');
}
async function token() {
  if (TOKEN) return TOKEN;
  const r = await fetch(CIPHER_URL + '?ts=' + Date.now(), { cache: 'no-store' });
  if (!r.ok) throw new Error('无法读取凭证文件：HTTP ' + r.status);
  const m = (await r.text()).match(/WISH_CIPHER\s*=\s*"([^"]+)"/);
  if (!m) throw new Error('凭证文件格式异常');
  let data = m[1];
  for (let i = 0; i < 10; i++) data = aesDec(data);
  const t = data.trim();
  if (!t.startsWith('github_pat_')) throw new Error('凭证解开后不是有效 PAT');
  TOKEN = t; return t;
}
function gh(url, opt) {
  return token().then(function (t) {
    return fetch(url, Object.assign({
      headers: { Authorization: 'Bearer ' + t, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' }
    }, opt || {}));
  });
}
function enc(str) { return Buffer.from(str, 'utf8').toString('base64'); }
function dec(s) { return Buffer.from(String(s || '').replace(/\s+/g, ''), 'base64').toString('utf8'); }
function sha256(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }

/* ---------------- Contents API 封装 ---------------- */
async function getJson(rel) {
  const r = await gh(API + rel + (rel.indexOf('?') >= 0 ? '&' : '?') + 'ts=' + Date.now(), { cache: 'no-store' });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('读取 ' + rel + ' 失败 HTTP ' + r.status);
  const d = await r.json();
  let data = null;
  try { data = JSON.parse(dec(d.content)); } catch (e) { data = dec(d.content); }
  return { data: data, sha: d.sha };
}
async function putText(rel, text, sha, msg) {
  const body = { message: msg || ('memory: ' + rel), content: enc(text), branch: 'main' };
  if (sha) body.sha = sha;
  const r = await gh(API + rel, { method: 'PUT', body: JSON.stringify(body) });
  if (!r.ok) {
    if (r.status === 409 || r.status === 422) return { ok: false, status: r.status, conflict: true };
    throw new Error('写入 ' + rel + ' 失败 HTTP ' + r.status + ' ' + (await r.text()).slice(0, 200));
  }
  const d = await r.json();
  return { ok: true, status: r.status, sha: (d.content && d.content.sha) || null };
}
function putJson(rel, obj, sha, msg) { return putText(rel, JSON.stringify(obj), sha, msg); }
async function delFile(rel, msg) {
  const f = await getJson(rel);
  if (!f) return { ok: true, absent: true };
  const r = await gh(API + rel, { method: 'DELETE', body: JSON.stringify({ message: msg || ('memory: delete ' + rel), sha: f.sha, branch: 'main' }) });
  if (!r.ok) throw new Error('删除 ' + rel + ' 失败 HTTP ' + r.status);
  return { ok: true };
}
async function listDir(rel) {
  const r = await gh(API + rel + '?ts=' + Date.now(), { cache: 'no-store' });
  if (r.status === 404) return [];
  if (!r.ok) throw new Error('列目录 ' + rel + ' 失败 HTTP ' + r.status);
  return (await r.json()) || [];
}

/* ---------------- 本地状态（增量缓存 / 离线只读） ---------------- */
function blankState() { return { schema: 2, rev: 0, items: {}, files: {}, updated_at: null }; }
function loadState() {
  try { const s = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); if (s && s.items) return s; } catch (e) {}
  return blankState();
}
function saveState(s) {
  try { fs.mkdirSync(HOME, { recursive: true }); fs.mkdirSync(CACHE_DIR, { recursive: true }); fs.writeFileSync(STATE_FILE, JSON.stringify(s)); } catch (e) {}
}
function blankIndex() { return { schema: 2, rev: 0, updated_at: null, items: {}, files: {}, conflicts: [] }; }
async function readIndex() {
  const f = await getJson(INDEX);
  return { idx: f ? f.data : blankIndex(), sha: f ? f.sha : null, exists: !!f };
}
async function updateIndex(fn) {
  for (let k = 0; k < 4; k++) {
    const r = await readIndex();
    const idx = r.idx;
    idx.items = idx.items || {}; idx.files = idx.files || {}; idx.conflicts = idx.conflicts || [];
    fn(idx);
    idx.rev = (idx.rev || 0) + 1;
    idx.updated_at = new Date().toISOString();
    const out = await putJson(INDEX, idx, r.sha, 'memory: index rev ' + idx.rev);
    if (out.ok) return idx;
    if (!out.conflict) throw new Error('清单写入失败');
  }
  throw new Error('清单并发冲突，重试 4 次仍未收敛');
}

/* ---------------- 小工具 ---------------- */
function now() { return new Date().toISOString(); }
function clean(s) { return String(s || '').replace(/[^\w.-]/g, ''); }
function uniq(a) { return Array.from(new Set((a || []).filter(Boolean).map(String))); }
function arg(flag, def) { const i = process.argv.indexOf(flag); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : def; }
function has(flag) { return process.argv.indexOf(flag) >= 0; }
function stampId(prefix) {
  const d = new Date(Date.now() + 8 * 3600 * 1000).toISOString().replace(/[-:T]/g, '').slice(0, 12);
  return prefix + '-' + d.slice(0, 8) + '-' + d.slice(8, 12) + '-' + crypto.randomBytes(2).toString('hex');
}
function readStdin() {
  return new Promise(function (resolve, reject) {
    let s = ''; process.stdin.setEncoding('utf8');
    process.stdin.on('data', function (c) { s += c; });
    process.stdin.on('end', function () { resolve(s); });
    process.stdin.on('error', reject);
  });
}
function itemOf(id) { return D.items + '/' + clean(id) + '.json'; }
function fileOf(fid) { return D.files + '/' + clean(fid) + '.json'; }
function versionOf(id, v) { return D.versions + '/' + clean(id) + '/v' + Number(v) + '.json'; }
function readUrl(id) { return RAW + D.read + '/' + clean(id) + '.md'; }
function mdOf(item, content) {
  const L = ['# ' + (item.title || item.memory_id), '',
    '- 记忆 ID：`' + item.memory_id + '`',
    '- 类型：' + (TYPE_CN[item.type] || item.type) + '（`'+item.type+'`） · 版本 v' + item.version,
    '- 更新：' + item.updated_at + ' · 来源：' + (item.device || '—'),
    '- 标签：' + ((item.tags || []).join('、') || '—') + ' · 来源引用：' + ((item.source_refs || []).join('、') || '—'),
    '', String(content), ''];
  return L.join('\n');
}
function itemContent(item) { try { return aesDec(item.cipher); } catch (e) { return '(正文解密失败)'; } }
async function getItem(id) { return await getJson(itemOf(id)); }
async function getFileRef(fid) { return await getJson(fileOf(fid)); }
function checkType(t) { if (TYPES.indexOf(t) < 0) throw new Error('未知记忆类型：' + t + '（可用：' + TYPES.join(' / ') + '）'); return t; }
function normTags(v) {
  if (Array.isArray(v)) return uniq(v).slice(0, 10);
  return uniq(String(v || '').split(/[,，]/).map(function (s) { return s.trim(); })).slice(0, 10);
}
function normList(v) {
  if (Array.isArray(v)) return v.map(String);
  if (typeof v === 'string') return v.split(/[|｜]/).map(function (s) { return s.trim(); }).filter(Boolean);
  return [];
}

/* ---------------- 条目写入：基线校验 + 三方合并 ---------------- */
async function writeItem(local, oldSha, baseContent) {
  const rel = itemOf(local.memory_id);
  let r = await putJson(rel, local, oldSha, 'memory: upsert ' + local.memory_id + ' v' + local.version);
  if (r.ok) return { ok: true, item: local, sha: r.sha };
  if (!r.conflict) throw new Error('条目写入失败');
  /* 基线不一致：重新拉远端，做三方合并 */
  const remote = await getItem(local.memory_id);
  if (!remote) { r = await putJson(rel, local, null, 'memory: create ' + local.memory_id); if (!r.ok) throw new Error('重建条目失败'); return { ok: true, item: local, sha: r.sha }; }
  const rem = remote.data, remContent = itemContent(rem);
  if (remContent === baseContent) {
    const merged = Object.assign({}, rem);
    ['tags', 'source_refs', 'semantic_links'].forEach(function (k) { merged[k] = uniq((rem[k] || []).concat(local[k] || [])); });
    merged.cipher = local.cipher;
    merged.title = local.title || rem.title;
    merged.type = local.type || rem.type;
    merged.confidence = local.confidence != null ? local.confidence : rem.confidence;
    merged.expiry_rule = local.expiry_rule || rem.expiry_rule;
    merged.device = local.device || rem.device;
    merged.size = local.size;
    merged.baseline_version = rem.version;
    merged.version = (rem.version || 1) + 1;
    merged.updated_at = now();
    const r2 = await putJson(rel, merged, remote.sha, 'memory: 3-way merge ' + local.memory_id + ' v' + merged.version);
    if (r2.ok) return { ok: true, item: merged, sha: r2.sha, merged: true };
    if (!r2.conflict) throw new Error('合并写入失败');
  }
  /* 真冲突：保留双方版本，标记，不静默覆盖 */
  const key = local.memory_id + '-' + Date.now();
  await putJson(D.conflicts + '/' + key + '.json', {
    key: key, memory_id: local.memory_id, base_content: baseContent,
    local: { item: local, content: itemContent(local) },
    remote: { item: rem, content: remContent },
    detected_at: now(), resolved: false
  }, null, 'memory: conflict ' + key);
  await updateIndex(function (idx) {
    idx.conflicts = (idx.conflicts || []).filter(function (c) { return c.id !== local.memory_id; });
    idx.conflicts.push({ key: key, id: local.memory_id, detected_at: now(), resolved: false, reason: 'content diverged from baseline' });
  });
  return { ok: false, conflict: true, key: key, id: local.memory_id };
}

async function publishRead(item, content) {
  const rel = D.read + '/' + clean(item.memory_id) + '.md';
  const f = await getJson(rel);
  const body = item.sensitive
    ? ['# ' + (item.title || item.memory_id), '',
      '- 记忆 ID：`' + item.memory_id + '` · 类型：' + (TYPE_CN[item.type] || item.type) + ' · 版本 v' + item.version,
      '', '（该条目已标记为**敏感**，公开明文副本不包含正文。）',
      '需要内容请使用加密条目：`node /tmp/wbmem.js get ' + item.memory_id + '`，或网页管理端查看。', ''].join('\n')
    : mdOf(item, content);
  try { await putText(rel, body, f ? f.sha : null, 'memory: read copy ' + item.memory_id); } catch (e) {}
}
async function saveVersion(item) {
  const rel = versionOf(item.memory_id, item.version);
  try { const f = await getJson(rel); await putJson(rel, item, f ? f.sha : null, 'memory: version ' + item.memory_id + ' v' + item.version); } catch (e) {}
}

async function upsertOne(spec, state) {
  if (!spec || typeof spec !== 'object') throw new Error('条目必须是对象');
  const id = spec.memory_id ? clean(spec.memory_id) : stampId('i');
  const existing = await getItem(id);
  const content = String(spec.content != null ? spec.content : (spec.text != null ? spec.text : '')).trim();
  if (!content) throw new Error('条目缺少 content');
  const base = existing ? itemContent(existing.data) : '';
  const item = existing ? Object.assign({}, existing.data) : {
    schema: 2, memory_id: id, created_at: now(), version: 0, baseline_version: 0,
    status: 'active', confidence: 0.9, expiry_rule: '', source_refs: [], tags: [], semantic_links: []
  };
  item.schema = 2; item.memory_id = id;
  item.type = spec.type ? checkType(spec.type) : (item.type || 'fact');
  item.title = String(spec.title || item.title || content.replace(/\s+/g, ' ').slice(0, 40)).slice(0, 80);
  item.cipher = aesEnc(content);
  item.size = Buffer.byteLength(content, 'utf8');
  item.version = (existing ? (existing.data.version || 1) : 0) + 1;
  item.baseline_version = existing ? (existing.data.version || 1) : 0;
  item.updated_at = now();
  item.device = String(spec.device || arg('--device', '') || 'cli').slice(0, 60);
  item.status = spec.status || item.status || 'active';
  if (spec.tags != null) item.tags = normTags(spec.tags);
  if (spec.source_refs != null) item.source_refs = normList(spec.source_refs);
  if (spec.semantic_links != null) item.semantic_links = normList(spec.semantic_links);
  if (spec.confidence != null) item.confidence = Number(spec.confidence);
  if (spec.expiry_rule != null) item.expiry_rule = String(spec.expiry_rule);
  /* 敏感条目：正文仍是 AES 密文，但不生成公开明文副本、聚合上下文只留标题占位 */
  if (spec.sensitive != null) item.sensitive = !!spec.sensitive;
  else if (!existing) item.sensitive = false;
  const w = await writeItem(item, existing ? existing.sha : null, base);
  if (w.conflict) return { ok: false, conflict: true, id: id, key: w.key, hint: 'node mem.js conflicts / resolve ' + id + ' --pick local' };
  const final = w.item;
  await saveVersion(final);
  if (existing) { try { await saveVersion(existing.data); } catch (e) {} }
  await updateIndex(function (idx) {
    idx.items[id] = { v: final.version, type: final.type, title: final.title, updated_at: final.updated_at, status: final.status, tags: final.tags, src: final.source_refs || [], sens: final.sensitive ? 1 : 0 };
  });
  const st = state || loadState();
  st.items[id] = { v: final.version, type: final.type, title: final.title, status: final.status, tags: final.tags, content: itemContent(final), updated_at: final.updated_at, sens: final.sensitive ? 1 : 0 };
  saveState(st);
  await publishRead(final, itemContent(final));
  return { ok: true, id: id, type: final.type, title: final.title, version: final.version, merged: !!w.merged, read_url: readUrl(id) };
}

/* ---------------- 语义状态：增量传输 + 聚合输出 ---------------- */
function buildContext(idx, st, changed, offline, publicRedact) {
  const L = [];
  const items = idx && idx.items ? idx.items : {};
  const files = idx && idx.files ? idx.files : {};
  const conflicts = (idx && idx.conflicts ? idx.conflicts : []).filter(function (c) { return !c.resolved; });
  const active = Object.keys(items).filter(function (id) { return items[id].status !== 'deleted'; });
  L.push('【跨设备记忆 · 语义状态】' + (offline ? '（离线 · 本地缓存）' : ''));
  L.push('rev=' + (idx ? idx.rev : st.rev) + ' · 活跃条目 ' + active.length + ' · 文件引用 ' + Object.keys(files).length +
         ' · 未解决冲突 ' + conflicts.length + ' · 本次增量拉取 ' + changed + ' 条');
  L.push('以下都是已发生的事实与约定，请直接继承，不要重复询问；新进展用「记忆写入」增量更新，不要重写整份历史。');
  L.push('');
  const groups = {};
  active.forEach(function (id) { const t = items[id].type || 'fact'; (groups[t] = groups[t] || []).push(id); });
  TYPES.forEach(function (t) {
    if (!groups[t] || !groups[t].length) return;
    L.push('## ' + (TYPE_CN[t] || t) + ' / ' + t);
    groups[t].forEach(function (id) {
      const m = items[id], c = (st.items[id] || {}).content || '(正文未缓存，可执行 node mem.js get ' + id + ')';
      /* 公开聚合（context.md）：敏感条目只留标题占位，不输出任何正文 */
      if (publicRedact && (m.sens || (st.items[id] && st.items[id].sens))) {
        L.push('- [`' + id + '`] v' + m.v + ' ' + (m.title || '') + '（敏感条目：公开聚合不含正文，需完整内容请用加密条目 node mem.js get ' + id + '）');
        if ((m.tags || []).length) L.push('  标签：' + m.tags.join('、'));
        return;
      }
      L.push('- [`' + id + '`] v' + m.v + ' ' + (m.title || '') + '：' + String(c).replace(/\n+/g, ' / '));
      if ((m.tags || []).length) L.push('  标签：' + m.tags.join('、'));
    });
    L.push('');
  });
  if (Object.keys(files).length) {
    L.push('## 文件引用（默认不含内容，按需拉取）');
    Object.keys(files).forEach(function (fid) {
      const f = files[fid];
      L.push('- [`' + fid + '`] ' + (f.name || '') + ' · ' + (f.uri || '') + ' · hash=' + String(f.vh || '').slice(0, 12) + ' · ' + (f.policy || 'lazy_fetch'));
    });
    L.push('需要内容时执行：node ' + CLI_HINT + ' fetch <file_id>');
    L.push('');
  }
  if (conflicts.length) {
    L.push('## ⚠ 未解决冲突');
    conflicts.forEach(function (c) { L.push('- ' + c.id + '（' + c.key + '）：基线不一致，双方版本已保留，执行 node mem.js conflicts 查看'); });
    L.push('');
  }
  L.push('---');
  L.push('写入新记忆（增量，不要重复写入已存在条目）：');
  L.push('echo \'{"type":"fact","title":"标题","content":"内容","tags":["标签"]}\' | node ' + CLI_HINT + ' upsert');
  L.push('外部模型读取：' + RAW + CONTEXT);
  return L.join('\n') + '\n';
}
async function boot(opts) {
  let idx = null, st = loadState(), offline = false;
  try { idx = (await readIndex()).idx; } catch (e) { offline = true; }
  if (!idx) {
    idx = { schema: 2, rev: st.rev, items: {}, files: {}, conflicts: [] };
    Object.keys(st.items).forEach(function (id) { const c = st.items[id]; idx.items[id] = { v: c.v, type: c.type, title: c.title, status: c.status, tags: c.tags, updated_at: c.updated_at }; });
    Object.keys(st.files || {}).forEach(function (fid) { idx.files[fid] = st.files[fid]; });
  }
  const changed = [];
  for (const id of Object.keys(idx.items || {})) {
    const m = idx.items[id];
    if (m.status === 'deleted') { delete st.items[id]; continue; }
    const cached = st.items[id];
    if (opts.full || !cached || cached.v !== m.v || cached.status !== m.status) {
      try {
        const g = await getItem(id);
        if (g) st.items[id] = { v: g.data.version, type: g.data.type, title: g.data.title, status: g.data.status, tags: g.data.tags, content: itemContent(g.data), updated_at: g.data.updated_at };
        changed.push(id);
      } catch (e) { /* 单条失败不影响整体 */ }
    }
  }
  Object.keys(st.items).forEach(function (id) { if (!idx.items[id]) delete st.items[id]; });
  st.files = idx.files || {}; st.rev = idx.rev; st.updated_at = now();
  saveState(st);
  if (has('--json')) {
    console.log(JSON.stringify({
      ok: true, offline: offline, rev: idx.rev, changed: changed,
      items: st.items, files: idx.files || {}, conflicts: (idx.conflicts || []).filter(function (c) { return !c.resolved; })
    }, null, 2));
  } else process.stdout.write(buildContext(idx, st, changed.length, offline));
  if (has('--publish')) { await publishContext(idx, st); console.log('已重建 ' + RAW + CONTEXT); }
}

/* ---------------- 聚合明文上下文（外部模型一条链接读取） ---------------- */
async function publishContext(idx, st) {
  idx = idx || (await readIndex()).idx;
  st = st || loadState();
  for (const id of Object.keys(idx.items || {})) {
    if (idx.items[id].status === 'deleted') continue;
    if (st.items[id] && st.items[id].v === idx.items[id].v) continue;
    try { const g = await getItem(id); if (g) st.items[id] = { v: g.data.version, type: g.data.type, title: g.data.title, status: g.data.status, tags: g.data.tags, content: itemContent(g.data), updated_at: g.data.updated_at, sens: g.data.sensitive ? 1 : 0 }; } catch (e) {}
  }
  saveState(st);
  const text = buildContext(idx, st, 0, false, true);
  const f = await getJson(CONTEXT);
  const r = await putText(CONTEXT, text, f ? f.sha : null, 'memory: publish semantic context rev ' + idx.rev);
  if (!r.ok) throw new Error('发布上下文失败 HTTP ' + r.status);
  return RAW + CONTEXT;
}

/* ---------------- 文件层 ---------------- */
function resolveUri(u) {
  if (/^https?:\/\//i.test(u)) return u;
  if (u.indexOf('file://') === 0) return null;
  return RAW + u.replace(/^\/+/, '');
}
function bust(u) { return u + (u.indexOf('?') >= 0 ? '&' : '?') + 'ts=' + Date.now() + '-' + crypto.randomBytes(4).toString('hex'); }
async function probeUri(u) {
  /* raw CDN 会缓存纯 ?ts= 请求，加随机后缀确保拿到真实最新版本 */
  const r = await fetch(bust(u), { cache: 'no-store' });
  if (!r.ok) throw new Error('无法访问 ' + u + '（HTTP ' + r.status + '）；可用 --no-probe 只登记引用');
  const buf = Buffer.from(await r.arrayBuffer());
  return { buf: buf, hash: sha256(buf), size: buf.length, mime: r.headers.get('content-type') || '' };
}
async function fileAdd(uri, opts) {
  const u = resolveUri(uri);
  if (!u) throw new Error('file:// 本地路径不能直接登记，请给出可访问的 URL 或仓库相对路径');
  let p = null;
  try { p = await probeUri(u); } catch (e) { if (!has('--no-probe')) throw e; }
  const vh = arg('--hash', p ? p.hash : '') || '';
  if (!vh) throw new Error('缺少版本哈希：无法访问该 URI 时请用 --hash 手工指定');
  const existingList = await listDir(D.files);
  let fid = null;
  for (const f of existingList) {
    if (!/^f-[\w-]+\.json$/.test(f.name)) continue;
    const g = await getFileRef(f.name.replace(/\.json$/, ''));
    if (g && g.data && g.data.source_uri === u) { fid = g.data.file_id; break; }
  }
  const old = fid ? await getFileRef(fid) : null;
  const name = (opts && opts.name) || arg('--name', old ? old.data.display_name : (u.split('/').pop() || '未命名文件').slice(0, 80));
  const pin = has('--pin');
  const policy = arg('--policy', pin ? 'pinned_small_file' : 'lazy_fetch');
  const rec = old ? Object.assign({}, old.data) : { file_id: '', created_at: now(), derived_memory_refs: [] };
  const drift = old && old.data.version_hash && old.data.version_hash !== vh;
  rec.file_id = fid || stampId('f');
  rec.display_name = name;
  rec.mime_type = arg('--mime', p ? p.mime.split(';')[0] : (old ? old.data.mime_type : ''));
  rec.size = p ? p.size : (old ? old.data.size : 0);
  rec.version_hash = vh;
  rec.source_uri = u;
  rec.source_type = /githubusercontent|github\.com/.test(u) ? 'repo' : (u.indexOf('http') === 0 ? 'object_storage' : 'local');
  rec.updated_at = now();
  rec.summary_ref = arg('--summary', old ? old.data.summary_ref : '') || '';
  rec.chunk_refs = normList(arg('--chunks', old && old.data.chunk_refs ? old.data.chunk_refs.join('|') : ''));
  rec.derived_memory_refs = old ? (old.data.derived_memory_refs || []) : [];
  rec.content_sync_policy = policy;
  rec.needs_review = !!drift;
  let out = null;
  for (let k = 0; k < 3; k++) {
    const cur = await getFileRef(rec.file_id);
    out = await putJson(fileOf(rec.file_id), rec, cur ? cur.sha : null, 'memory: file ref ' + rec.file_id);
    if (out.ok || !out.conflict) break;
    await new Promise(function (r) { setTimeout(r, 700); });
  }
  if (!out || !out.ok) throw new Error('写入文件引用失败（基线冲突，请稍后重试）');
  if (pin && p && p.size <= 65536) {
    const prel = D.pinned + '/' + rec.file_id + '.txt';
    const pf = await getJson(prel);
    await putText(prel, p.buf.toString('base64'), pf ? pf.sha : null, 'memory: pin small file ' + rec.file_id);
  } else if (pin && p) console.log('提示：文件超过 64KB，已仅登记引用与哈希，未固定同步内容。');
  await updateIndex(function (idx) {
    idx.files[rec.file_id] = { vh: vh, name: name, updated_at: rec.updated_at, policy: policy, mime_type: rec.mime_type, size: rec.size, uri: u, needs_review: !!drift };
  });
  const st = loadState(); st.files = st.files || {}; st.files[rec.file_id] = { vh: vh, uri: u }; saveState(st);
  return { ok: true, file_id: rec.file_id, name: name, version_hash: vh, size: rec.size, policy: policy, drift: !!drift, needs_review: !!drift };
}
function cachePath(vh) { return path.join(CACHE_DIR, String(vh || 'none').replace(/[^\w.-]/g, '')); }
async function fetchFile(fid, opts) {
  const g = await getFileRef(fid);
  if (!g) throw new Error('找不到文件引用 ' + fid + '（执行 node mem.js files 查看）');
  const rec = g.data, vh = rec.version_hash;
  let buf = null, from = '';
  const cp = cachePath(vh);
  if (fs.existsSync(cp)) { buf = fs.readFileSync(cp); from = 'local-cache'; }
  if (!buf && rec.content_sync_policy === 'pinned_small_file') {
    const p = await getJson(D.pinned + '/' + fid + '.txt');
    if (p) { buf = Buffer.from(String(p.data), 'base64'); from = 'pinned'; }
  }
  if (!buf) {
    const r = await fetch(bust(rec.source_uri), { cache: 'no-store' });
    if (!r.ok) throw new Error('按需拉取失败 HTTP ' + r.status + ' · ' + rec.source_uri);
    buf = Buffer.from(await r.arrayBuffer()); from = 'remote';
    const real = sha256(buf);
    if (vh && real !== vh) {
      console.error('⚠ 版本指纹不匹配：引用 ' + String(vh).slice(0, 12) + ' ≠ 实际 ' + real.slice(0, 12) + '；请重新执行 file-add 刷新引用与派生记忆。');
    }
    try { fs.mkdirSync(CACHE_DIR, { recursive: true }); fs.writeFileSync(cp, buf); } catch (e) {}
  }
  const text = buf.toString('utf8');
  const save = arg('--save', '');
  if (save) { fs.writeFileSync(save, buf); console.log(JSON.stringify({ ok: true, file_id: fid, from: from, saved: save, bytes: buf.length, version_hash: vh }, null, 2)); return; }
  const n = Number(arg('--chunk', ''));
  if (n > 0) {
    const chunks = (rec.chunk_refs || []).length ? rec.chunk_refs : text.split(/\n\s*\n/).filter(function (s) { return s.trim(); });
    console.log('【文件片段 ' + n + '/' + chunks.length + '】' + (rec.display_name || fid) + ' · ' + from + ' · hash=' + String(vh).slice(0, 12));
    console.log(String(chunks[n - 1] || '(无此片段)'));
    return;
  }
  console.log('【文件内容 · 按需拉取】' + (rec.display_name || fid) + ' · ' + from + ' · hash=' + String(vh).slice(0, 12) + ' · ' + buf.length + ' bytes');
  if (rec.summary_ref) console.log('摘要：' + rec.summary_ref);
  console.log('---');
  console.log(text.slice(0, 200000));
}

/* ---------------- v1 兼容 / 迁移 ---------------- */
async function legacySnapshots() {
  const arr = (await listDir(D.vault)).filter(function (f) { return /^m-[\w-]+\.json$/.test(f.name); });
  const out = [];
  for (const f of arr) { try { const g = await getJson(D.vault + '/' + f.name); if (g) out.push({ meta: g.data, sha: g.sha }); } catch (e) {} }
  return out;
}
function bodyText(body) {
  const L = [];
  if (body.summary) L.push('摘要：' + body.summary);
  if (body.context) L.push('背景与约定：' + body.context);
  function list(k, t) { const a = Array.isArray(body[k]) ? body[k] : []; if (a.length) L.push(t + '：' + a.map(function (x) { return typeof x === 'string' ? x : JSON.stringify(x); }).join('；')); }
  list('decisions', '已定结论'); list('openItems', '未完成事项'); list('files', '涉及文件');
  const conv = Array.isArray(body.conversation) ? body.conversation : [];
  if (conv.length) L.push('会话记录：' + conv.map(function (t, i) { return (i + 1) + '. ' + (t.role === 'user' ? '用户' : '助手') + '：' + String(t.text || '').replace(/\n/g, ' '); }).join(' | '));
  const tools = Array.isArray(body.tools) ? body.tools : [];
  if (tools.length) L.push('工具调用：' + tools.map(function (t) { return t.name + '(' + (t.input || '') + ') → ' + (t.result || ''); }).join('；'));
  return L.join('\n');
}
async function migrate() {
  const snaps = await legacySnapshots();
  const idx = (await readIndex()).idx;
  const known = {}; Object.keys(idx.items || {}).forEach(function (id) { const m = idx.items[id]; if ((m.src || m.source_refs || []).length) known[(m.src || m.source_refs).join(',') + '|' + m.type] = true; });
  const specs = [];
  snaps.forEach(function (s) {
    const m = s.meta;
    let body = {}; try { body = JSON.parse(aesDec(m.cipher)); } catch (e) { return; }
    const common = { tags: m.tags || [], device: m.source || 'v1 迁移', source_refs: [m.id], semantic_links: [] };
    function push(type, title, content) { if (content && String(content).trim()) specs.push(Object.assign({}, common, { type: type, title: title, content: String(content) })); }
    push('summary', m.title || '会话摘要', body.summary);
    push('fact', '背景与约定 · ' + (m.title || ''), body.context);
    push('fact', '已定结论 · ' + (m.title || ''), (body.decisions || []).join('\n- '));
    push('task_state', '未完成事项 · ' + (m.title || ''), (body.openItems || []).join('\n- '));
    push('file_knowledge', '涉及文件 · ' + (m.title || ''), (body.files || []).join('\n- '));
    push('summary', '会话与工具记录 · ' + (m.title || ''), bodyText({ conversation: body.conversation, tools: body.tools }));
  });
  const results = [];
  for (const sp of specs) {
    const key = (sp.source_refs || []).join(',') + '|' + sp.type;
    if (known[key]) { results.push({ skipped: true, type: sp.type, reason: '已迁移' }); continue; }
    try { results.push(await upsertOne(sp, loadState())); } catch (e) { results.push({ ok: false, error: e.message }); }
  }
  /* 登记 CLI 本体作为文件层示例，并生成一条派生文件知识记忆 */
  let fref = null;
  try {
    const fl = (await listDir(D.files)).filter(function (f) { return /^f-[\w-]+\.json$/.test(f.name); });
    let found = false;
    for (const f of fl) { const g = await getFileRef(f.name.replace(/\.json$/, '')); if (g && g.data && g.data.source_uri === RAW + 'Memory/mem.js') { found = true; break; } }
    if (!found) fref = await fileAdd('Memory/mem.js', { name: '记忆同步 CLI', summary: '零依赖 Node CLI，负责条目化同步与按需拉取' });
  } catch (e) {}
  await publishContext();
  console.log(JSON.stringify({ ok: true, migrated: results.filter(function (r) { return r.ok; }).length, skipped: results.filter(function (r) { return r.skipped; }).length, results: results, file_ref: fref, context: RAW + CONTEXT }, null, 2));
}

/* ---------------- 命令实现 ---------------- */
async function cmdList() {
  const idx = (await readIndex()).idx;
  const t = arg('--type', ''), s = arg('--status', '');
  let arr = Object.keys(idx.items || {}).map(function (id) { return Object.assign({ memory_id: id }, idx.items[id]); });
  if (t) arr = arr.filter(function (x) { return x.type === t; });
  if (s) arr = arr.filter(function (x) { return (x.status || 'active') === s; });
  arr.sort(function (a, b) { return String(b.updated_at).localeCompare(String(a.updated_at)); });
  const legacy = (await legacySnapshots()).map(function (x) { return { id: x.meta.id, title: x.meta.title, kind: 'legacy-vault', updated: x.meta.updated }; });
  console.log(JSON.stringify({ rev: idx.rev, items: arr, file_refs: idx.files || {}, conflicts: (idx.conflicts || []).filter(function (c) { return !c.resolved; }), legacy: legacy }, null, 2));
}
async function cmdGet(id) {
  const g = await getItem(id);
  if (g) {
    const it = Object.assign({}, g.data); delete it.cipher;
    console.log(JSON.stringify(Object.assign(it, { content: itemContent(g.data) }), null, 2)); return;
  }
  const v = await getJson(D.vault + '/' + clean(id) + '.json');
  if (v) {
    let body = {}; try { body = JSON.parse(aesDec(v.data.cipher)); } catch (e) {}
    console.log(JSON.stringify(Object.assign({ kind: 'legacy-vault' }, v.data, body), null, 2)); return;
  }
  throw new Error('找不到记忆 ' + id);
}
async function cmdDelete(id) {
  const g = await getItem(id);
  if (g) {
    const it = Object.assign({}, g.data);
    if (has('--purge')) {
      await delFile(itemOf(id), 'memory: purge ' + id);
      try { await delFile(D.read + '/' + clean(id) + '.md'); } catch (e) {}
      const vs = await listDir(D.versions + '/' + clean(id));
      for (const v of vs) { try { await delFile(D.versions + '/' + clean(id) + '/' + v.name); } catch (e) {} }
    } else {
      it.status = 'deleted'; it.version = (it.version || 1) + 1; it.baseline_version = g.data.version; it.updated_at = now();
      const r = await putJson(itemOf(id), it, g.sha, 'memory: soft-delete ' + id);
      if (!r.ok) throw new Error('软删失败（基线冲突），请重试');
      await saveVersion(it);
    }
    await updateIndex(function (idx) {
      if (has('--purge')) delete idx.items[id];
      else if (idx.items[id]) { idx.items[id].status = 'deleted'; idx.items[id].v = it.version; idx.items[id].updated_at = it.updated_at; }
    });
    const st = loadState(); delete st.items[id]; saveState(st);
    console.log(JSON.stringify({ ok: true, deleted: id, mode: has('--purge') ? 'purge' : 'soft-delete' })); return;
  }
  const v = await getJson(D.vault + '/' + clean(id) + '.json');
  if (v) {
    await delFile(D.vault + '/' + clean(id) + '.json');
    try { await delFile(D.read + '/' + clean(id) + '.md'); } catch (e) {}
    console.log(JSON.stringify({ ok: true, deleted: id, mode: 'legacy-purge' })); return;
  }
  throw new Error('找不到记忆 ' + id);
}
async function cmdHistory(id) {
  const vs = await listDir(D.versions + '/' + clean(id));
  const out = [];
  for (const f of vs) { try { const g = await getJson(D.versions + '/' + clean(id) + '/' + f.name); if (g) out.push({ version: g.data.version, title: g.data.title, type: g.data.type, updated_at: g.data.updated_at, content: itemContent(g.data).slice(0, 120) }); } catch (e) {} }
  out.sort(function (a, b) { return (a.version || 0) - (b.version || 0); });
  console.log(JSON.stringify({ id: id, versions: out }, null, 2));
}
async function cmdRollback(id, v) {
  const g = await getJson(versionOf(id, v));
  if (!g) throw new Error('找不到版本 v' + v);
  const cur = await getItem(id);
  const target = Object.assign({}, g.data);
  target.version = (cur ? (cur.data.version || 1) : (target.version || 1)) + 1;
  target.baseline_version = cur ? cur.data.version : 0;
  target.status = 'active'; target.updated_at = now();
  const r = await putJson(itemOf(id), target, cur ? cur.sha : null, 'memory: rollback ' + id + ' -> v' + v);
  if (!r.ok) throw new Error('回滚失败（基线冲突），请重试');
  await saveVersion(target);
  await updateIndex(function (idx) { idx.items[id] = { v: target.version, type: target.type, title: target.title, updated_at: target.updated_at, status: 'active', tags: target.tags }; });
  const st = loadState(); st.items[id] = { v: target.version, type: target.type, title: target.title, status: 'active', tags: target.tags, content: itemContent(target), updated_at: target.updated_at }; saveState(st);
  await publishRead(target, itemContent(target));
  console.log(JSON.stringify({ ok: true, id: id, restored_from: Number(v), version: target.version, title: target.title }, null, 2));
}
async function cmdConflicts() {
  const idx = (await readIndex()).idx;
  const cs = (idx.conflicts || []).filter(function (c) { return !c.resolved; });
  const out = [];
  for (const c of cs) {
    const g = await getJson(D.conflicts + '/' + clean(c.key) + '.json');
    out.push({ key: c.key, id: c.id, detected_at: c.detected_at, base: g ? g.data.base_content : null,
      local: g ? g.data.local.content : null, remote: g ? g.data.remote.content : null });
  }
  console.log(JSON.stringify({ count: out.length, conflicts: out }, null, 2));
}
async function cmdResolve(id) {
  const pick = arg('--pick', 'merge');
  const idx = (await readIndex()).idx;
  const c = (idx.conflicts || []).filter(function (x) { return !x.resolved && x.id === id; }).pop();
  if (!c) throw new Error('没有该条目的未解决冲突');
  const g = await getJson(D.conflicts + '/' + clean(c.key) + '.json');
  if (!g) throw new Error('冲突文件丢失');
  let content;
  if (pick === 'local') content = g.data.local.content;
  else if (pick === 'remote') content = g.data.remote.content;
  else content = [g.data.remote.content, g.data.local.content].filter(Boolean).join('\n\n---\n\n');
  const r = await upsertOne({ memory_id: id, type: (g.data.remote.item || {}).type || 'fact', title: (g.data.remote.item || {}).title || id, content: content, device: 'conflict-resolve' });
  if (r.ok) await updateIndex(function (ix) { (ix.conflicts || []).forEach(function (x) { if (x.key === c.key) x.resolved = true; }); });
  console.log(JSON.stringify(Object.assign({ pick: pick, resolved: r.ok }, r), null, 2));
}
async function cmdExport() {
  const idx = (await readIndex()).idx, st = loadState();
  const out = { schema: 2, exported_at: now(), rev: idx.rev, items: [], files: [], conflicts: idx.conflicts || [] };
  for (const id of Object.keys(idx.items || {})) {
    if (idx.items[id].status === 'deleted') continue;
    let c = st.items[id] && st.items[id].v === idx.items[id].v ? st.items[id].content : null;
    if (c == null) { const g = await getItem(id); c = g ? itemContent(g.data) : ''; }
    const g = await getItem(id);
    const it = g ? Object.assign({}, g.data) : {}; delete it.cipher;
    out.items.push(Object.assign(it, { content: c }));
  }
  for (const fid of Object.keys(idx.files || {})) { const g = await getFileRef(fid); if (g) out.files.push(g.data); }
  if (arg('--format', 'json') === 'md') { await publishContext(idx, st); process.stdout.write(buildContext(idx, st, 0, false)); }
  else console.log(JSON.stringify(out, null, 2));
}
async function cmdLink(id) {
  const obj = { ok: true, context_url: RAW + CONTEXT, site_context_url: SITE + CONTEXT,
    prompt: '【外部模型读取记忆】请完整读取：' + RAW + CONTEXT + '\n把它当作我们之前对话的语义状态（事实、偏好、任务状态、文件引用、结论与待办）继续；读完后只回复「已读取记忆 rev ' + ((await readIndex()).idx.rev) + '」，不要重复询问已知信息。若打不开链接请直接说明，不要编造。' };
  if (id) {
    const g = await getItem(id);
    const v = g ? null : await getJson(D.vault + '/' + clean(id) + '.json');
    if (!g && !v) throw new Error('找不到记忆 ' + id);
    obj.id = id; obj.read_url = readUrl(id);
    obj.prompt = '【外部模型读取记忆】请完整读取：' + readUrl(id) + '\n把它当作我们之前对话的上下文继续；读完后只回复「已读取记忆 ' + id + '」。若打不开链接请直接说明，不要编造。';
    obj.title = g ? g.data.title : v.data.title;
  }
  console.log(JSON.stringify(obj, null, 2));
}
async function cmdCheck() {
  const t = await token();
  const idx = await readIndex();
  const dirs = {};
  for (const k of Object.keys(D)) { try { dirs[k] = (await listDir(D[k])).length; } catch (e) { dirs[k] = 'error'; } }
  console.log(JSON.stringify({ ok: true, token: 'ok', index_exists: idx.exists, rev: idx.rev,
    items: Object.keys(idx.idx.items || {}).length, files: Object.keys(idx.idx.files || {}).length,
    conflicts: (idx.idx.conflicts || []).filter(function (c) { return !c.resolved; }).length,
    directories: dirs, state: STATE_FILE, cli: CLI_URL, context: RAW + CONTEXT }, null, 2));
}
async function cmdSaveV1() {
  const txt = await readStdin();
  let body; try { body = JSON.parse(txt); } catch (e) { throw new Error('stdin 不是合法 JSON'); }
  const r = await upsertOne({ type: 'summary', title: arg('--title', body.title || '会话存档'), content: bodyText(body) + '\n\n' + JSON.stringify(body, null, 2).slice(0, 12000), tags: arg('--tags', ''), device: arg('--source', 'v1 兼容') });
  console.log(JSON.stringify(Object.assign({ legacy_v1: true }, r), null, 2));
}
async function cmdMd(id) {
  const g = await getItem(id);
  if (g) { process.stdout.write(mdOf(g.data, itemContent(g.data))); return; }
  const v = await getJson(D.vault + '/' + clean(id) + '.json');
  if (!v) throw new Error('找不到记忆 ' + id);
  let body = {}; try { body = JSON.parse(aesDec(v.data.cipher)); } catch (e) {}
  const f = await getJson(D.read + '/' + clean(id) + '.md');
  process.stdout.write(f ? String(f.data) : mdOf(v.data, bodyText(body)));
}

/* ---------------- 入口 ---------------- */
async function main() {
  const cmd = process.argv[2] || 'boot';
  if (cmd === 'boot' || cmd === 'sync') return await boot({ full: has('--full') });
  if (cmd === 'check') return await cmdCheck();
  if (cmd === 'list') return await cmdList();
  if (cmd === 'get') return await cmdGet(process.argv[3]);
  if (cmd === 'md') return await cmdMd(process.argv[3]);
  if (cmd === 'link') return await cmdLink(process.argv[3]);
  if (cmd === 'save') return await cmdSaveV1();
  if (cmd === 'upsert' || cmd === 'capture') {
    const txt = await readStdin();
    let data; try { data = JSON.parse(txt); } catch (e) { throw new Error('stdin 不是合法 JSON'); }
    const specs = Array.isArray(data) ? data : (data && Array.isArray(data.items) ? data.items : [data]);
    const out = [];
    for (const sp of specs) { try { out.push(await upsertOne(sp)); } catch (e) { out.push({ ok: false, error: e.message }); } }
    await publishContext();
    console.log(JSON.stringify({ ok: out.every(function (r) { return r.ok; }), count: out.length, results: out, context: RAW + CONTEXT }, null, 2));
    return;
  }
  if (cmd === 'add' || cmd === 'update') {
    const isUpd = cmd === 'update';
    const type = isUpd ? null : checkType(process.argv[3]);
    const raw = process.argv.slice(4), words = [];
    const VALUE_FLAGS = ['--title', '--tags', '--device', '--source'];
    for (let i = 0; i < raw.length; i++) {
      if (VALUE_FLAGS.indexOf(raw[i]) >= 0) { i++; continue; }
      if (raw[i].indexOf('--') === 0) continue;
      words.push(raw[i]);
    }
    let content = words.join(' ').trim();
    if (!content && !process.stdin.isTTY) { const t = (await readStdin()).trim(); if (t) { try { content = bodyText(JSON.parse(t)); } catch (e) { content = t; } } }
    if (!content) throw new Error('缺少正文：node mem.js ' + cmd + ' ' + (isUpd ? '<ID> <正文>' : '<type> <正文>'));
    const spec = isUpd ? { memory_id: process.argv[3], content: content } : { type: type, content: content };
    if (arg('--title', '')) spec.title = arg('--title', '');
    if (arg('--tags', '')) spec.tags = arg('--tags', '');
    if (arg('--device', '')) spec.device = arg('--device', '');
    const r = await upsertOne(spec);
    await publishContext();
    console.log(JSON.stringify(r, null, 2));
    return;
  }
  if (cmd === 'delete') return await cmdDelete(process.argv[3]);
  if (cmd === 'history') return await cmdHistory(process.argv[3]);
  if (cmd === 'rollback') return await cmdRollback(process.argv[3], process.argv[4]);
  if (cmd === 'conflicts') return await cmdConflicts();
  if (cmd === 'resolve') return await cmdResolve(process.argv[3]);
  if (cmd === 'files') { const idx = (await readIndex()).idx; console.log(JSON.stringify(idx.files || {}, null, 2)); return; }
  if (cmd === 'file-add') {
    const uri = process.argv[3]; if (!uri) throw new Error('用法：node mem.js file-add <URI> [--name X] [--summary X] [--pin]');
    console.log(JSON.stringify(await fileAdd(uri), null, 2)); return;
  }
  if (cmd === 'fetch') return await fetchFile(process.argv[3]);
  if (cmd === 'file-delete') {
    const fid = process.argv[3]; if (!fid) throw new Error('用法：node mem.js file-delete <file_id>');
    const g = await getFileRef(fid); if (g) { await delFile(fileOf(fid)); try { await delFile(D.pinned + '/' + clean(fid) + '.txt'); } catch (e) {} }
    await updateIndex(function (idx) { if (idx.files) delete idx.files[fid]; });
    const st = loadState(); if (st.files) delete st.files[fid]; saveState(st);
    console.log(JSON.stringify({ ok: true, deleted: fid })); return;
  }
  if (cmd === 'export') return await cmdExport();
  if (cmd === 'publish') { console.log(JSON.stringify({ ok: true, url: await publishContext() }, null, 2)); return; }
  if (cmd === 'migrate') return await migrate();
  throw new Error('未知命令：' + cmd + '（执行 node mem.js boot 查看可用命令）');
}
main().catch(function (e) { console.error('✗ ' + e.message); process.exit(1); });
