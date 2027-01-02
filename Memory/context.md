【跨设备记忆 · 语义状态】
rev=18 · 活跃条目 8 · 文件引用 1 · 未解决冲突 0
以下都是已发生的事实与约定，请直接继承，不要重复询问；新进展用「记忆写入」增量更新，不要重写整份历史。

## 事实 / fact
- [`i-20270102-1937-bbbd`] v1 背景与约定 · 搭建跨设备对话记忆系统：用户维护公开仓库 DyWriteCode/DyWriteCode.github.io（GitHub Pages 站点 https://dywritecode.github.io）。发现手机端 WorkBuddy 和电脑端 WorkBuddy 只是账号互通、对话不互通，希望：1) 提前给一段系统提示词，之后用触发词把当前对话（含工具调用情况）总结上传成一份记忆；2) 在另一台设备用触发词凭记忆 ID 继承全部内容；3) 网页端可查询、更改、删除记忆。本次会话完成了这套系统。
  标签：记忆系统、架构、工具记录
- [`i-20270102-1937-ae9b`] v1 已定结论 · 搭建跨设备对话记忆系统：存储：GitHub Contents API，仓库 Memory/vault/ 目录，每份记忆一个 JSON 文件，ID 形如 m-20270102-1600-6ea7 / - 凭证：复用站点已有 wish-cipher.js 密文（10 轮 AES），CLI 与网页端自动解开，不要求用户在设备间传递 Token / - 正文：1 轮 AES（CryptoJS OpenSSL salted 格式）加密后存 cipher 字段；标题、时间、标签、来源、字数明文，供列表展示 / - 协议：系统提示词定义触发词 记忆存档 / 记忆继承 <ID> / 记忆列表 / 记忆更新 <ID> / 记忆删除 <ID>，并支持「记忆继承（内联）」粘贴 JSON 兜底 / - 网页端需要 ?key= 口令访问，页面 noindex，且从 pages.json 与合集页排除 / - 记忆是 AI 按协议整理的结构化快照（含工具调用记录），不是 WorkBuddy 自动同步的原始会话日志
  标签：记忆系统、架构、工具记录
- [`i-20270102-1938-3d8f`] v3 路线 A 已实现：记忆同步层 v2 采用条目化 + 增量清单 + sha 基线合并 + 文件引用按需拉取
  标签：架构、v2

## 偏好 / preference
- [`i-20270102-1944-9718`] v2 网页端写入测试：偏好：条目化语义状态优先于聊天全文；文件默认只登记引用；冲突不静默覆盖。
  标签：测试、偏好

## 任务状态 / task_state
- [`i-20270102-1937-4bd9`] v1 未完成事项 · 搭建跨设备对话记忆系统：在另一台设备上粘贴系统提示词，执行一次 curl 准备命令，再试「记忆继承 <本记忆ID>」 / - 如需长期多份记忆，可用触发词定期存档或更新同一 ID
  标签：记忆系统、架构、工具记录

## 文件知识 / file_knowledge
- [`i-20270102-1937-9cca`] v1 涉及文件 · 搭建跨设备对话记忆系统：Memory/mem.js —— 命令行桥，list/get/save/update/delete/check / - Memory/index.html —— 网页管理端（口令门禁 + 加密正文读写） / - Memory/vault/<ID>.json —— 每份记忆一个文件（正文密文、元数据明文） / - .github/scripts/generate_pages.py —— IGNORE_DIRS 增加 Memory，避免 pages.json 收录 / - NewYearCommon/wish-cipher.js —— 复用已有加密凭证（未改动）
  标签：记忆系统、架构、工具记录

## 会话摘要 / summary
- [`i-20270102-1937-214d`] v1 搭建跨设备对话记忆系统：为解决手机端与电脑端 WorkBuddy 对话不互通，在 GitHub Pages 站点上搭建了「跨设备对话记忆库」：命令行桥 + 网页管理端 + 触发词协议，正文加密存入仓库，凭记忆 ID 在另一台设备继承上下文。
  标签：记忆系统、架构、工具记录
- [`i-20270102-1937-8256`] v1 会话与工具记录 · 搭建跨设备对话记忆系统：会话记录：1. 用户：希望利用网站做对话记忆储存：提前给提示词，通过对应提示词把当前对话总结上传整理为记忆；另一台设备通过提示词获取某份记忆的 ID 并继承所有内容（含工具调用情况），网页端可查询更改删除。 | 2. 助手：确认站点已有可写 GitHub Contents API 的加密凭证（NewYearCommon/wish-cipher.js，10 轮 AES 密文，口令派生方式与 CryptoJS OpenSSL 格式一致），决定复用它作为凭证来源，避免在各设备单独配置 PAT；记忆正文单独用 1 轮 AES 加密落盘，元数据明文便于列表。 | 3. 助手：实现 CLI 桥 Memory/mem.js（零依赖 Node 18+）：list/get/save/update/delete/check，从线上 wish-cipher.js 取凭证，正文 AES 加密为 Memory/vault/<ID>.json；实现网页端 Memory/index.html（口令门禁、列表/查看/编辑/新建/导入/导出/删除、复制系统提示词与继承块）。 / 工具调用：Bash(git pull --rebase origin main（每次提交前必须）) → 拉取机器人提交，无冲突；Bash(curl 到 api.github.com/repos/.../contents/Memory/vault) → 404（目录尚未创建，save 后自动创建）；Bash(node Memory/mem.js save --title ... < /tmp/test_mem.json) → ok, 生成 ID 并写入 Memory/vault；Bash(node Memory/mem.js delete <临时ID>) → 删除自检记忆；Bash(python3 -m http.server 8791 --bind 127.0.0.1) → 本地预览服务；Bash(python3 tmp/test_memory.py) → 网页端 CRUD 全链路通过
  标签：记忆系统、架构、工具记录

## 文件引用（默认不含内容，按需拉取）
- [`f-20270102-1938-9c68`] mem.js · https://raw.githubusercontent.com/DyWriteCode/DyWriteCode.github.io/main/Memory/mem.js · hash=4eaea14cf595 · lazy_fetch
需要内容时执行：node /tmp/wbmem.js fetch <file_id>

---
写入新记忆（增量）：
echo '{"type":"fact","title":"标题","content":"内容","tags":["标签"]}' | node /tmp/wbmem.js upsert
外部模型读取：https://raw.githubusercontent.com/DyWriteCode/DyWriteCode.github.io/main/Memory/context.md
