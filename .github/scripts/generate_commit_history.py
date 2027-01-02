#!/usr/bin/env python3
# -*- coding: utf-8 -*-

import subprocess
import json
import os
import re
import sys

# 分类定义：feature=功能与内容更新 / memory=记忆系统 / wish=许愿 / action=机器人自动提交
CAT_LABELS = {
    'feature': '功能·内容',
    'memory': '记忆',
    'wish': '许愿',
    'action': 'Action',
}

MEM_ID_RE = re.compile(r'i-\d{8}-\d{4}-[0-9a-f]{4}')


def load_memory_titles():
    """从 Memory/index.json 读取记忆 ID -> 标题 映射，用于给 memory 提交补充可读标题。"""
    titles = {}
    for path in ('Memory/index.json', 'Memory/index.json.bak'):
        try:
            with open(path, 'r', encoding='utf-8') as f:
                idx = json.load(f)
            items = idx.get('items', {})
            if isinstance(items, dict):
                items = [dict(v, memory_id=k) if isinstance(v, dict) else {'memory_id': k} for k, v in items.items()]
            for it in items:
                if not isinstance(it, dict):
                    continue
                mid = it.get('memory_id') or it.get('id')
                title = it.get('title')
                if mid and title and mid not in titles:
                    titles[mid] = title
                if mid and title and mid not in titles:
                    titles[mid] = title
        except Exception:
            continue
    return titles


MEM_TITLES = {}


def classify_commit(author, subject, files):
    low = subject.lower()
    if author == 'github-actions[bot]' or '[skip ci]' in low:
        return 'action'
    if low.startswith('memory') or any(f.startswith('Memory/') for f in files):
        return 'memory'
    if low.startswith('wish') or any(f.startswith('NewYear/') for f in files):
        return 'wish'
    return 'feature'


def mem_title_of(subject):
    m = MEM_ID_RE.search(subject)
    if m:
        return MEM_TITLES.get(m.group(0), '')
    return ''


def get_commit_data():
    try:
        output = subprocess.check_output(
            ['git', 'log', '--pretty=format:%H|%an|%ad|%s', '--date=iso', '--name-only', '-z'],
            text=True
        )
        commits = []
        for block in output.split('\x00'):
            block = block.strip('\n')
            if not block:
                continue
            lines = block.split('\n')
            parts = lines[0].split('|', 3)
            if len(parts) == 4:
                files = [l.strip() for l in lines[1:] if l.strip()]
                commits.append({
                    'hash': parts[0][:7],
                    'author': parts[1],
                    'date': parts[2],
                    'subject': parts[3],
                    'cat': classify_commit(parts[1], parts[3], files),
                    'mem': mem_title_of(parts[3])
                })
        return commits
    except subprocess.CalledProcessError as e:
        print(f"Error running git log: {e}", file=sys.stderr)
        return []

def get_asset_version():
    try:
        with open('version.json', 'r', encoding='utf-8') as f:
            return json.load(f)['version'].split('-')[0]
    except Exception:
        return '20261230182500'

def generate_html(commits):
    repo = os.environ.get('GITHUB_REPOSITORY', 'DyWriteCode/DyWriteCode.github.io')
    json_data = json.dumps(commits, ensure_ascii=False)
    asset_v = get_asset_version()

    html_template = f'''<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>📜 提交历史</title>
    <link rel="stylesheet" href="preview_assets/commit-history.css?v={asset_v}">
    <style>
    .cat-chips{{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0 4px}}
    .chip{{font-family:inherit;font-size:13px;padding:6px 14px;border-radius:999px;border:1px solid #cbd5e1;background:#fff;color:#475569;cursor:pointer;transition:all .15s}}
    .chip b{{font-weight:600;margin-left:4px;color:#334155}}
    .chip:hover{{border-color:#3b82f6}}
    .chip.on{{background:rgba(59,130,246,.12);border-color:#3b82f6;color:#1d4ed8}}
    .chip.on b{{color:#1d4ed8}}
    .badge{{display:inline-block;font-size:10.5px;padding:1.5px 9px;border-radius:999px;margin-right:8px;vertical-align:1px;border:1px solid transparent;white-space:nowrap}}
    .badge.feature{{color:#1d4ed8;border-color:rgba(59,130,246,.45);background:rgba(59,130,246,.1)}}
    .badge.memory{{color:#6d28d9;border-color:rgba(139,92,246,.45);background:rgba(139,92,246,.1)}}
    .badge.wish{{color:#b45309;border-color:rgba(245,158,11,.5);background:rgba(245,158,11,.12)}}
    .badge.action{{color:#475569;border-color:rgba(100,116,139,.5);background:rgba(100,116,139,.12)}}
    .mem-title{{display:block;font-size:11.5px;color:#64748b;margin-top:3px}}
    .mem-title::before{{content:'↳ 记忆：'}}
    .legend{{font-size:12px;color:#64748b;margin:6px 0 10px}}
    </style>
</head>
<body>
<div class="container">
    <div class="header">
        <h1>📜 提交历史 <small>— 所有版本</small></h1>
        <div class="commit-count" id="totalCount">共 0 条</div>
    </div>
    <div class="cat-chips" id="catChips"></div>
    <div class="legend">🏷️ 分类说明：<b>功能·内容</b> = 页面/脚本/样式等站点改动 · <b>记忆</b> = 跨设备记忆库读写 · <b>许愿</b> = 心愿与新年内容 · <b>Action</b> = 机器人自动提交（版本号、资源链接、归档等）</div>
    <div class="search-area">
        <span class="search-icon">🔍</span>
        <input type="text" id="searchInput" placeholder="搜索哈希、作者、备注或日期…" title="支持 hash: / h:、author: / a:、subject: / s:、date: / d: 前缀" autofocus>
        <div class="search-meta">
            <span class="match-info" id="matchInfo">0 / 0</span>
            <button class="nav-btn" id="prevBtn" title="上一个匹配 (Shift+Enter)">↑</button>
            <button class="nav-btn" id="nextBtn" title="下一个匹配 (Enter)">↓</button>
            <button class="clear-btn" id="clearBtn" title="清除搜索">✕</button>
        </div>
    </div>
    <div class="table-wrap">
        <table>
            <thead><tr><th style="width:10%;">哈希</th><th style="width:19%;">作者</th><th style="width:21%;">日期</th><th style="flex:1;">备注</th></tr></thead>
            <tbody id="commitBody"></tbody>
        </table>
        <div id="noResult" class="no-results" style="display:none;">🔎 没有匹配的提交</div>
    </div>
</div>
<script>
(function() {{
    'use strict';
    const commitData = {json_data};
    const repo = '{repo}';

    const CAT_LABEL = {{feature:'功能·内容', memory:'记忆', wish:'许愿', action:'Action'}};
    let currentCat = 'all';

    const tbody = document.getElementById('commitBody');
    const noResult = document.getElementById('noResult');
    const totalCount = document.getElementById('totalCount');
    const searchInput = document.getElementById('searchInput');
    const matchInfo = document.getElementById('matchInfo');
    const prevBtn = document.getElementById('prevBtn');
    const nextBtn = document.getElementById('nextBtn');
    const clearBtn = document.getElementById('clearBtn');

    // ----- 分类筛选 chips -----
    const catChips = document.getElementById('catChips');
    const catCounts = {{}};
    commitData.forEach(c => {{ catCounts[c.cat] = (catCounts[c.cat] || 0) + 1; }});
    const chipDefs = [['all', '全部', commitData.length]]
        .concat(['feature', 'memory', 'wish', 'action'].map(k => [k, CAT_LABEL[k], catCounts[k] || 0]));
    chipDefs.forEach(([key, label, n]) => {{
        const btn = document.createElement('button');
        btn.className = 'chip' + (key === 'all' ? ' on' : '');
        btn.dataset.cat = key;
        btn.innerHTML = label + ' <b>' + n + '</b>';
        btn.addEventListener('click', () => {{
            currentCat = key;
            catChips.querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === btn));
            performSearch();
        }});
        catChips.appendChild(btn);
    }});

    // ----- 作者颜色生成 -----
    const authorColorMap = new Map();
    const avatarColors = ['#3b82f6','#8b5cf6','#ec4899','#ef4444','#f59e0b','#10b981','#06b6d4','#6366f1','#d946ef','#f97316','#14b8a6'];
    function getAuthorColor(author) {{
        if (authorColorMap.has(author)) return authorColorMap.get(author);
        let hash = 0;
        for (let i = 0; i < author.length; i++) hash = author.charCodeAt(i) + ((hash << 5) - hash);
        const color = avatarColors[Math.abs(hash) % avatarColors.length];
        authorColorMap.set(author, color);
        return color;
    }}

    // 转义正则特殊字符
    function escapeRegExp(str) {{
        return str.replace(/[.*+?^${{}}()|[\]\\\\]/g, '\\\\$&');
    }}

    /**
     * 渲染表格，并可对指定字段添加高亮
     */
    function renderTable(data, highlightFields, query) {{
        if (data.length === 0) {{
            tbody.innerHTML = '';
            noResult.style.display = 'block';
            totalCount.textContent = '共 0 条';
            return;
        }}
        noResult.style.display = 'none';
        totalCount.textContent = `共 ${{data.length}} 条`;

        let html = '';
        data.forEach(item => {{
            const color = getAuthorColor(item.author);
            const initial = item.author.charAt(0).toUpperCase();

            // 各字段原始内容
            let hashText = item.hash;
            let authorText = item.author;
            let dateText = item.date;
            let subjectText = item.subject;

            // 如果指定了高亮字段且查询词存在，则对相应字段进行高亮替换
            if (highlightFields && highlightFields.length && query) {{
                const regex = new RegExp(escapeRegExp(query), 'gi');
                if (highlightFields.includes('hash')) {{
                    hashText = hashText.replace(regex, match => `<span class="highlight">${{match}}</span>`);
                }}
                if (highlightFields.includes('author')) {{
                    authorText = authorText.replace(regex, match => `<span class="highlight">${{match}}</span>`);
                }}
                if (highlightFields.includes('date')) {{
                    dateText = dateText.replace(regex, match => `<span class="highlight">${{match}}</span>`);
                }}
                if (highlightFields.includes('subject')) {{
                    subjectText = subjectText.replace(regex, match => `<span class="highlight">${{match}}</span>`);
                }}
            }}

            let catBadge = '<span class="badge ' + item.cat + '">' + (CAT_LABEL[item.cat] || '') + '</span>';
            let memLine = item.mem ? '<span class="mem-title">' + item.mem + '</span>' : '';

            html += `<tr data-cat="${{item.cat}}" data-hash="${{item.hash}}" data-author="${{item.author}}" data-date="${{item.date}}" data-subject="${{item.subject}}">
                <td><span class="hash">${{hashText}}</span></td>
                <td><span class="author-tag"><span class="avatar" style="background:${{color}};">${{initial}}</span>${{authorText}}</span></td>
                <td class="date">${{dateText}}</td>
                <td class="subject">${{catBadge}}${{subjectText}}${{memLine}}</td>
            </tr>`;
        }});
        tbody.innerHTML = html;
    }}

    // 初始渲染（无高亮）
    renderTable(commitData);

    // ----- 双击跳转 GitHub -----
    tbody.addEventListener('dblclick', function(e) {{
        const tr = e.target.closest('tr');
        if (!tr) return;
        const hash = tr.dataset.hash;
        if (hash) window.open(`https://github.com/${{repo}}/commit/${{hash}}`, '_blank');
    }});

    // ============================================================
    // 增强搜索功能：字段前缀、过滤、高亮、导航
    // ============================================================
    function parseSearch(input) {{
        const trimmed = input.trim();
        if (!trimmed) return {{ field: null, value: '' }};
        const lower = trimmed.toLowerCase();
        const prefixMap = {{
            'hash:': 'hash', 'h:': 'hash',
            'author:': 'author', 'a:': 'author',
            'date:': 'date', 'd:': 'date',
            'subject:': 'subject', 's:': 'subject'
        }};
        for (const [key, field] of Object.entries(prefixMap)) {{
            if (lower.startsWith(key)) {{
                const value = trimmed.slice(key.length).trim();
                if (value) return {{ field, value }};
                break;
            }}
        }}
        return {{ field: null, value: trimmed }};
    }}

    // 辅助函数：将日期字符串标准化为 YYYY-MM-DD，并处理查询中的非零填充
    function normalizeDateForMatch(dateStr) {{
        // dateStr 形如 "2026-08-15 10:30:00 +0800"，取前10位
        return dateStr.substring(0, 10);
    }}
    function normalizeQueryDate(query) {{
        // 将用户输入的日期补零，如 "2026-8-15" -> "2026-08-15"
        const parts = query.split('-');
        if (parts.length !== 3) return query; // 不是标准日期格式，原样返回
        const year = parts[0].padStart(4, '0');
        const month = parts[1].padStart(2, '0');
        const day = parts[2].padStart(2, '0');
        return `${{year}}-${{month}}-${{day}}`;
    }}

    let currentMatches = [], currentIndex = -1;

    function performSearch() {{
        const {{ field, value: rawQuery }} = parseSearch(searchInput.value);
        let query = rawQuery; // 原始查询词

        // 清空搜索状态（未输入或清空）——仍需应用分类筛选
        if (!query) {{
            const byCat = commitData.filter(item => currentCat === 'all' || item.cat === currentCat);
            renderTable(byCat);
            currentMatches = [];
            currentIndex = -1;
            matchInfo.textContent = '0 / 0';
            prevBtn.disabled = true;
            nextBtn.disabled = true;
            clearBtn.classList.remove('visible');
            noResult.style.display = 'none';
            return;
        }}

        clearBtn.classList.add('visible');

        // 标准化查询（仅针对日期字段）
        let queryForFilter = query;
        let dateNormalizedQuery = null;
        if (field === 'date') {{
            // 尝试将用户输入转为 YYYY-MM-DD
            dateNormalizedQuery = normalizeQueryDate(query);
            // 同时保留原始query用于高亮显示（高亮时显示原词）
            queryForFilter = dateNormalizedQuery;
        }}

        // ---------- 过滤数据 ----------
        const filtered = commitData.filter(item => {{
            if (currentCat !== 'all' && item.cat !== currentCat) return false;
            if (field) {{
                let value = item[field];
                if (field === 'date') {{
                    // 日期字段特殊处理：取日期部分并标准化比较
                    const datePart = normalizeDateForMatch(value);
                    return datePart.toLowerCase().includes(queryForFilter.toLowerCase());
                }} else {{
                    return value && value.toLowerCase().includes(query.toLowerCase());
                }}
            }} else {{
                // 全局搜索：对所有字段进行搜索，其中日期也做标准化；记忆提交同时搜索其条目标题
                const hashMatch = item.hash.toLowerCase().includes(query.toLowerCase());
                const authorMatch = item.author.toLowerCase().includes(query.toLowerCase());
                const datePart = normalizeDateForMatch(item.date);
                const dateMatch = datePart.toLowerCase().includes(query.toLowerCase());
                const subjectMatch = item.subject.toLowerCase().includes(query.toLowerCase());
                const memMatch = !!(item.mem && item.mem.toLowerCase().includes(query.toLowerCase()));
                return hashMatch || authorMatch || dateMatch || subjectMatch || memMatch;
            }}
        }});

        // ---------- 决定高亮字段 ----------
        let highlightFields = [];
        if (field) {{
            highlightFields = [field];
        }} else {{
            // 全局搜索：只高亮 hash 和 subject（避免破坏 author 标签），日期不参与高亮（日期格式复杂）
            highlightFields = ['hash', 'subject'];
        }}

        // ---------- 渲染过滤后的数据并应用高亮 ----------
        // 高亮时使用的查询词：对于日期字段，用原始查询词（用户输入的），因为高亮目标是日期字段的完整字符串，可能包含时间等，但我们在 renderTable 中对 date 进行高亮时，将使用原始 query 去匹配
        // 但是我们在 renderTable 中高亮 date 字段时，我们需要用原始 query（未经标准化），因为用户期望看到原始输入的高亮。
        // 然而我们过滤时使用了标准化后的 query，所以过滤出的数据中 date 字段是完整的。高亮时仍用原始 query 去匹配。
        // 注意：如果 query 是 "2026-8-15"，而 date 是 "2026-08-15 ..."，则高亮不会匹配，因为子串不同。所以对 date 高亮我们不做，或者我们可以在高亮时也标准化？但为了用户体验，我们不对 date 进行高亮，因为日期格式固定，用户输入可能不完全匹配，高亮意义不大。所以我们就不对 date 高亮。
        // 因此，在 highlightFields 中去掉 date（如果有的话）
        if (highlightFields.includes('date')) {{
            // 如果字段搜索是 date，高亮时使用原始 query，但可能不匹配，所以我们可以用标准化后的 query 来高亮，但会高亮完整日期部分。
            // 建议：对 date 字段高亮时，使用标准化后的 queryForFilter 来匹配，但为了统一，我们改用原始 query 也行，但可能不匹配。
            // 更稳健的做法：在 renderTable 中对 date 字段的高亮逻辑，将 date 和 query 都标准化后再比较，但高亮时替换的是匹配的子串，这比较复杂。
            // 简化：不对日期进行高亮，只过滤。因为日期搜索通常用于定位，高亮不是必须。
            highlightFields = highlightFields.filter(f => f !== 'date');
        }}
        // 对于全局搜索，我们原本就不包含 date，所以没问题。

        renderTable(filtered, highlightFields, query);

        // 获取当前所有可见行（已过滤）
        const rows = tbody.querySelectorAll('tr');
        currentMatches = Array.from(rows);
        currentIndex = -1;
        if (currentMatches.length > 0) {{
            currentIndex = 0;
            currentMatches[0].classList.add('current-match');
            currentMatches[0].scrollIntoView({{ block: 'nearest', behavior: 'smooth' }});
            prevBtn.disabled = false;
            nextBtn.disabled = false;
        }} else {{
            prevBtn.disabled = true;
            nextBtn.disabled = true;
        }}
        matchInfo.textContent = currentMatches.length > 0 ? `1 / ${{currentMatches.length}}` : '0 / 0';
        // 注意：totalCount 已在 renderTable 中更新为过滤后的数量
    }}

    function navigate(delta) {{
        if (currentMatches.length === 0) return;
        if (currentIndex >= 0) currentMatches[currentIndex].classList.remove('current-match');
        currentIndex = (currentIndex + delta + currentMatches.length) % currentMatches.length;
        currentMatches[currentIndex].classList.add('current-match');
        currentMatches[currentIndex].scrollIntoView({{ block: 'nearest', behavior: 'smooth' }});
        matchInfo.textContent = `${{currentIndex+1}} / ${{currentMatches.length}}`;
    }}

    // ----- 事件绑定 -----
    searchInput.addEventListener('input', performSearch);
    searchInput.addEventListener('keydown', e => {{
        if (e.key === 'Enter') {{
            e.preventDefault();
            if (e.shiftKey) navigate(-1);
            else navigate(1);
        }}
    }});
    prevBtn.addEventListener('click', () => navigate(-1));
    nextBtn.addEventListener('click', () => navigate(1));
    clearBtn.addEventListener('click', () => {{
        searchInput.value = '';
        performSearch();
        searchInput.focus();
    }});
    document.addEventListener('keydown', e => {{
        if ((e.ctrlKey || e.metaKey) && e.key === 'f') {{
            e.preventDefault();
            searchInput.focus();
            searchInput.select();
        }}
    }});

    // 初始化搜索状态（显示全部）
    performSearch();
}})();
</script>
</body>
</html>'''

    with open('commit-history.html', 'w', encoding='utf-8') as f:
        f.write(html_template)

    print(f"✅ commit-history.html 已生成，包含 {len(commits)} 条提交记录")
    print(f"📌 仓库名: {repo}，双击行跳转至对应的 GitHub Commit")
    print("🔍 搜索增强: 支持 hash:/h:, author:/a:, date:/d:, subject:/s: 前缀，无前缀全局搜索")

if __name__ == '__main__':
    MEM_TITLES.update(load_memory_titles())
    commits = get_commit_data()
    if not commits:
        print("⚠️ 未获取到提交记录，生成空页面", file=sys.stderr)
    n_mem = sum(1 for c in commits if c['cat'] == 'memory')
    n_wish = sum(1 for c in commits if c['cat'] == 'wish')
    n_action = sum(1 for c in commits if c['cat'] == 'action')
    n_feature = sum(1 for c in commits if c['cat'] == 'feature')
    generate_html(commits)
    print(f"🏷️ 分类统计: 功能·内容 {n_feature} / 记忆 {n_mem} / 许愿 {n_wish} / Action {n_action}；记忆标题映射 {len(MEM_TITLES)} 条")