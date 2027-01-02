#!/usr/bin/env node
/* WorkBuddy 对话记忆 · 命令行桥（零依赖，Node 18+）
   用法：
     node mem.js list                        列出全部记忆（ID / 标题 / 时间 / 标签）
     node mem.js get <ID>                    取出某份记忆全文（已解密），用于继承上下文
     node mem.js save --title "标题" [--tags "a,b"] [--source "设备"]   < 记忆正文.json
     node mem.js update <ID>                 用 stdin 的正文 JSON 覆盖该记忆
     node mem.js delete <ID>                删除某份记忆
     node mem.js link <ID>                  输出外部模型（DeepSeek / 豆包等）可读的明文链接
     node mem.js md <ID>                    输出该记忆的明文 Markdown 副本
     node mem.js check                       检查凭证与仓库连通性

   正文为一段 JSON（结构见 protocol.md）；落盘时用站点口令 AES 加密，仓库里只存密文。
   同时导出一份明文 Markdown 副本到 Memory/read/<ID>.md，供其他网页端模型按资源 ID 直接读取。
   凭证从站点公开的 wish-cipher.js 读取并按既有算法解开，无需在设备上单独配置 Token。
*/
'use strict';
const crypto = require('node:crypto');

const REPO = 'DyWriteCode/DyWriteCode.github.io';
const DIR = 'Memory/vault';
const READ_DIR = 'Memory/read';
const API = 'https://api.github.com/repos/' + REPO + '/contents/' + DIR;
const READ_API = 'https://api.github.com/repos/' + REPO + '/contents/' + READ_DIR;
const READ_RAW = 'https://raw.githubusercontent.com/' + REPO + '/main/' + READ_DIR + '/';
const CIPHER_URL = 'https://raw.githubusercontent.com/DyWriteCode/DyWriteCode.github.io/main/NewYear/NewYearCommon/wish-cipher.js';
const PWD = Buffer.from('Dy' + '20090918', 'utf8');
const FIXIV = Buffer.from('0123456789abcdef', 'utf8');

function evp(n, salt) {
  let parts = [], prev = Buffer.alloc(0);
  const s = salt || Buffer.alloc(0);
  while (Buffer.concat(parts).length < n) {
    prev = crypto.createHash('md5').update(Buffer.concat([prev, PWD, s])).digest();
    parts.push(prev);
  }
  return Buffer.concat(parts).slice(0, n);
}
/* 与 CryptoJS 的 OpenSSL(salted) 格式互操作 */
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
  const r = await fetch(CIPHER_URL + '?ts=' + Date.now(), { cache: 'no-store' });
  if (!r.ok) throw new Error('无法读取凭证文件：HTTP ' + r.status);
  const js = await r.text();
  const m = js.match(/WISH_CIPHER\s*=\s*"([^"]+)"/);
  if (!m) throw new Error('凭证文件格式异常');
  let data = m[1];
  for (let i = 0; i < 10; i++) data = aesDec(data);
  const t = data.trim();
  if (!t.startsWith('github_pat_')) throw new Error('凭证解开后不是有效 PAT');
  return t;
}
function gh(path, opt) {
  return token().then(function (t) {
    return fetch(path, Object.assign({
      headers: { Authorization: 'Bearer ' + t, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' }
    }, opt || {}));
  });
}
function enc(str) {
  const b = Buffer.from(str, 'utf8');
  return b.toString('base64');
}
function dec(content) {
  return Buffer.from(String(content || '').replace(/\s+/g, ''), 'base64').toString('utf8');
}
function readStdin() {
  return new Promise(function (resolve, reject) {
    let s = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', function (c) { s += c; });
    process.stdin.on('end', function () { resolve(s); });
    process.stdin.on('error', reject);
  });
}
function newId() {
  const d = new Date(Date.now() + 8 * 3600 * 1000).toISOString().replace(/[-:T]/g, '').slice(0, 12);
  return 'm-' + d.slice(0, 8) + '-' + d.slice(8, 12) + '-' + crypto.randomBytes(2).toString('hex');
}
function now() { return new Date().toISOString(); }
function fileOf(id) { return API + '/' + encodeURIComponent(id.replace(/[^\w.-]/g, '')) + '.json'; }
function cleanId(id) { return String(id || '').replace(/[^\w.-]/g, ''); }
function readUrl(id) { return READ_RAW + cleanId(id) + '.md'; }
function readFileOf(id) { return READ_API + '/' + encodeURIComponent(cleanId(id)) + '.md'; }
function mdOf(meta, body) {
  const L = [];
  L.push('# 对话记忆 · ' + (meta.title || '未命名记忆'));
  L.push('');
  L.push('- 资源 ID：`' + meta.id + '`');
  L.push('- 创建：' + (meta.created || '—') + ' · 更新：' + (meta.updated || '—'));
  L.push('- 来源：' + (meta.source || '—') + ' · 标签：' + ((meta.tags || []).join('、') || '—'));
  L.push('- 本文件是供其他 AI（DeepSeek / 豆包等）直接读取的明文副本，请勿公开传播。');
  L.push('');
  if (body.summary) { L.push('## 摘要'); L.push(''); L.push(String(body.summary)); L.push(''); }
  if (body.context) { L.push('## 背景与约定'); L.push(''); L.push(String(body.context)); L.push(''); }
  const conv = Array.isArray(body.conversation) ? body.conversation : [];
  if (conv.length) {
    L.push('## 对话记录'); L.push('');
    conv.forEach(function (t, i) {
      const role = t.role === 'user' ? '用户' : (t.role === 'assistant' ? '助手' : (t.role || '发言'));
      L.push('### ' + (i + 1) + '. ' + role); L.push('');
      if (t.text) L.push(String(t.text));
      (t.tools || []).forEach(function (tool) {
        L.push('- 工具 `' + (tool.name || '') + '`：' + (tool.input || '') + (tool.result ? ' → ' + tool.result : ''));
      });
      L.push('');
    });
  }
  const tools = Array.isArray(body.tools) ? body.tools : [];
  if (tools.length) {
    L.push('## 工具调用'); L.push('');
    tools.forEach(function (tool, i) {
      L.push((i + 1) + '. **' + (tool.name || '工具') + '**');
      if (tool.input) L.push('   - 参数：' + tool.input);
      if (tool.result) L.push('   - 结果：' + tool.result);
    });
    L.push('');
  }
  function list(sec, title) {
    const a = Array.isArray(body[sec]) ? body[sec] : [];
    if (!a.length) return;
    L.push('## ' + title); L.push('');
    a.forEach(function (x) { L.push('- ' + (typeof x === 'string' ? x : JSON.stringify(x))); });
    L.push('');
  }
  list('files', '涉及文件');
  list('decisions', '已定结论');
  list('openItems', '未完成事项');
  if (body.raw) { L.push('## 关键原文'); L.push(''); L.push(String(body.raw)); L.push(''); }
  const used = ['summary', 'context', 'conversation', 'tools', 'files', 'decisions', 'openItems', 'raw'];
  const extra = Object.keys(body).filter(function (k) { return used.indexOf(k) < 0; });
  if (extra.length) {
    const obj = {};
    extra.forEach(function (k) { obj[k] = body[k]; });
    L.push('## 其他字段'); L.push(''); L.push('```json'); L.push(JSON.stringify(obj, null, 2)); L.push('```'); L.push('');
  }
  return L.join('\n').trim() + '\n';
}
function externalPrompt(id, title) {
  return '【外部模型读取记忆】\n请完整读取以下链接中的记忆文件，并把它当作我们之前对话的上下文继续：\n' + readUrl(id) + '\n\n资源 ID：' + id + (title ? '（' + title + '）' : '') + '\n要求：\n1. 请打开链接并读取全文（摘要、背景、对话记录、工具调用、结论、待办都要读）。\n2. 读完后只回复一句「已读取记忆 ' + id + '」，然后按记忆中的背景、约定与未完成事项继续，不要重复询问已知信息。\n3. 如果无法打开链接，请直接告诉我「无法读取链接」，由我粘贴全文，不要编造内容。';
}
async function readSha(id) {
  const r = await gh(readFileOf(id) + '?ts=' + Date.now(), { cache: 'no-store' });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('读取明文副本信息失败 HTTP ' + r.status);
  return (await r.json()).sha;
}
async function putRead(id, meta, body, sha) {
  const payload = { message: 'memory: sync read copy ' + id, content: enc(mdOf(meta, body)), branch: 'main' };
  if (sha) payload.sha = sha;
  const r = await gh(readFileOf(id), { method: 'PUT', body: JSON.stringify(payload) });
  if (!r.ok) throw new Error('写入明文副本失败 HTTP ' + r.status + ' ' + (await r.text()).slice(0, 160));
}
async function delRead(id) {
  const sha = await readSha(id);
  if (!sha) return;
  const r = await gh(readFileOf(id), { method: 'DELETE', body: JSON.stringify({ message: 'memory: delete read copy ' + id, sha: sha, branch: 'main' }) });
  if (!r.ok && r.status !== 404) throw new Error('删除明文副本失败 HTTP ' + r.status);
}
function parseBody(txt) {
  let body;
  try { body = JSON.parse(txt); } catch (e) { throw new Error('stdin 不是合法 JSON'); }
  if (!body || typeof body !== 'object') throw new Error('记忆正文必须是 JSON 对象');
  return body;
}
async function getFile(id) {
  const r = await gh(fileOf(id) + '?ts=' + Date.now(), { cache: 'no-store' });
  if (r.status === 404) throw new Error('找不到记忆 ' + id);
  if (!r.ok) throw new Error('读取失败 HTTP ' + r.status);
  const d = await r.json();
  let meta;
  try { meta = JSON.parse(dec(d.content)); } catch (e) { throw new Error('记忆文件格式异常'); }
  return { meta: meta, sha: d.sha };
}
async function putFile(id, meta, sha, msg) {
  const body = { message: msg, content: enc(JSON.stringify(meta)), branch: 'main' };
  if (sha) body.sha = sha;
  const r = await gh(fileOf(id), { method: 'PUT', body: JSON.stringify(body) });
  if (!r.ok) throw new Error('写入失败 HTTP ' + r.status + ' ' + (await r.text()).slice(0, 200));
  return r.json();
}
function arg(flag, def) {
  const i = process.argv.indexOf(flag);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : def;
}
async function main() {
  const cmd = process.argv[2] || 'list';
  if (cmd === 'check') {
    const r = await gh(API + '?ts=' + Date.now(), { cache: 'no-store' });
    const rr = await gh(READ_API + '?ts=' + Date.now(), { cache: 'no-store' });
    console.log(JSON.stringify({ ok: r.ok, status: r.status, vault: API, read_dir: READ_API, read_status: rr.status }));
    if (r.status === 404) console.log('提示：vault 目录还没有文件，save 之后会自动创建。');
    return;
  }
  if (cmd === 'md') {
    const id = process.argv[3];
    if (!id) throw new Error('用法：node mem.js md <ID>');
    const f = await getFile(id);
    const body = JSON.parse(aesDec(f.meta.cipher));
    process.stdout.write(mdOf(f.meta, body));
    return;
  }
  if (cmd === 'link') {
    const id = process.argv[3];
    if (!id) throw new Error('用法：node mem.js link <ID>');
    const f = await getFile(id);
    console.log(JSON.stringify({
      ok: true, id: id, title: f.meta.title,
      read_url: readUrl(id),
      site_url: 'https://dywritecode.github.io/Memory/read/' + cleanId(id) + '.md',
      prompt: externalPrompt(id, f.meta.title)
    }, null, 2));
    return;
  }
  if (cmd === 'list') {
    const r = await gh(API + '?ts=' + Date.now(), { cache: 'no-store' });
    if (r.status === 404) { console.log('[]'); return; }
    if (!r.ok) throw new Error('列目录失败 HTTP ' + r.status);
    const arr = (await r.json()).filter(function (f) { return /^m-[\w-]+\.json$/.test(f.name); });
    const out = [];
    for (const f of arr) {
      try {
        const d = await gh(f.url + '&ts=' + Date.now(), { cache: 'no-store' });
        const meta = JSON.parse(dec((await d.json()).content));
        out.push({ id: meta.id, title: meta.title, created: meta.created, updated: meta.updated, source: meta.source, tags: meta.tags, size: meta.size });
      } catch (e) { out.push({ id: f.name.replace(/\.json$/, ''), title: '(读取失败)', error: String(e.message) }); }
    }
    out.sort(function (a, b) { return String(b.updated).localeCompare(String(a.updated)); });
    console.log(JSON.stringify(out, null, 2));
    return;
  }
  if (cmd === 'get') {
    const id = process.argv[3];
    if (!id) throw new Error('用法：node mem.js get <ID>');
    const f = await getFile(id);
    const body = JSON.parse(aesDec(f.meta.cipher));
    console.log(JSON.stringify(Object.assign({}, body, {
      id: f.meta.id, title: f.meta.title, created: f.meta.created,
      updated: f.meta.updated, source: f.meta.source, tags: f.meta.tags
    }), null, 2));
    return;
  }
  if (cmd === 'save' || cmd === 'update') {
    const body = parseBody(await readStdin());
    const plain = JSON.stringify(body, null, 2);
    let id, meta = {}, sha;
    if (cmd === 'save') {
      id = newId();
      meta = {
        v: 1, id: id, title: arg('--title', body.title || '未命名记忆'),
        created: now(), updated: now(),
        source: arg('--source', body.source || 'WorkBuddy'),
        tags: String(arg('--tags', (body.tags || []).join(','))).split(/[,，]/).map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 8)
      };
    } else {
      id = process.argv[3];
      if (!id) throw new Error('用法：node mem.js update <ID> < 正文.json');
      const f = await getFile(id);
      meta = f.meta; sha = f.sha;
      meta.title = arg('--title', body.title || meta.title);
      meta.source = arg('--source', body.source || meta.source);
      if (process.argv.indexOf('--tags') >= 0) meta.tags = String(arg('--tags', '')).split(/[,，]/).map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 8);
      meta.updated = now();
    }
    meta.size = Buffer.byteLength(plain, 'utf8');
    meta.cipher = aesEnc(plain);
    await putFile(id, meta, sha, 'memory: ' + cmd + ' ' + meta.title);
    const rsha = await readSha(id);
    await putRead(id, meta, body, rsha);
    console.log(JSON.stringify({ ok: true, id: id, title: meta.title, updated: meta.updated, size: meta.size, read_url: readUrl(id), prompt: externalPrompt(id, meta.title) }, null, 2));
    return;
  }
  if (cmd === 'delete') {
    const id = process.argv[3];
    if (!id) throw new Error('用法：node mem.js delete <ID>');
    const f = await getFile(id);
    const r = await gh(fileOf(id), { method: 'DELETE', body: JSON.stringify({ message: 'memory: delete ' + id, sha: f.sha, branch: 'main' }) });
    if (!r.ok) throw new Error('删除失败 HTTP ' + r.status);
    await delRead(id);
    console.log(JSON.stringify({ ok: true, deleted: id }));
    return;
  }
  throw new Error('未知命令：' + cmd);
}
main().catch(function (e) { console.error('✗ ' + e.message); process.exit(1); });
