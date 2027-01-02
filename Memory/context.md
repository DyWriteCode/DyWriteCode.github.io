【跨设备记忆 · 语义状态】
rev=36 · 活跃条目 14 · 文件引用 1 · 未解决冲突 0 · 本次增量拉取 0 条
以下都是已发生的事实与约定，请直接继承，不要重复询问；新进展用「记忆写入」增量更新，不要重写整份历史。

## 事实 / fact
- [`i-20270102-1937-bbbd`] v1 背景与约定 · 搭建跨设备对话记忆系统：用户维护公开仓库 DyWriteCode/DyWriteCode.github.io（GitHub Pages 站点 https://dywritecode.github.io）。发现手机端 WorkBuddy 和电脑端 WorkBuddy 只是账号互通、对话不互通，希望：1) 提前给一段系统提示词，之后用触发词把当前对话（含工具调用情况）总结上传成一份记忆；2) 在另一台设备用触发词凭记忆 ID 继承全部内容；3) 网页端可查询、更改、删除记忆。本次会话完成了这套系统。
  标签：记忆系统、架构、工具记录
- [`i-20270102-1937-ae9b`] v1 已定结论 · 搭建跨设备对话记忆系统：存储：GitHub Contents API，仓库 Memory/vault/ 目录，每份记忆一个 JSON 文件，ID 形如 m-20270102-1600-6ea7 / - 凭证：复用站点已有 wish-cipher.js 密文（10 轮 AES），CLI 与网页端自动解开，不要求用户在设备间传递 Token / - 正文：1 轮 AES（CryptoJS OpenSSL salted 格式）加密后存 cipher 字段；标题、时间、标签、来源、字数明文，供列表展示 / - 协议：系统提示词定义触发词 记忆存档 / 记忆继承 <ID> / 记忆列表 / 记忆更新 <ID> / 记忆删除 <ID>，并支持「记忆继承（内联）」粘贴 JSON 兜底 / - 网页端需要 ?key= 口令访问，页面 noindex，且从 pages.json 与合集页排除 / - 记忆是 AI 按协议整理的结构化快照（含工具调用记录），不是 WorkBuddy 自动同步的原始会话日志
  标签：记忆系统、架构、工具记录
- [`i-20270102-1938-3d8f`] v5 路线 A 已实现：记忆同步层 v2 采用条目化 + 增量清单 + sha 基线合并 + 文件引用按需拉取
  标签：架构、v2
- [`i-20270102-2122-57fa`] v2 站点仓库提交与推送方式：站点仓库：DyWriteCode/DyWriteCode.github.io（本地克隆位于沙箱工作目录 repo/；PAT 存放在上一级 token.txt，绝不写入记忆、仓库或任何日志）。 / 一、提交网站文件（代码/页面/脚本）的标准方式 / 1) 若有未提交改动而又要先同步：git stash push -m "wip"； / 2) git pull --rebase origin main —— 必须执行：bot 工作流与记忆系统会通过 GitHub Contents API 直接提交，远端经常前进； / 3) git add -A && git commit -m "说明改动"，作者统一用 git -c user.name="DyWriteCode" -c user.email="133732260+DyWriteCode@users.noreply.github.com"； / 4) 再次 git pull --rebase origin main； / 5) TOKEN=$(cat ../token.txt); git push "https://x-access-token:${TOKEN}@github.com/DyWriteCode/DyWriteCode.github.io.git" HEAD:main。 / 二、常见问题 / - 有未提交改动时不能 pull --rebase：先 stash 再 pull，再 stash pop（有冲突手工合并）。 / - push 报 cannot lock ref ... is at ... but expected ...：并发写入，重新 git pull --rebase origin main 后再 push，重试即可。 / - 账号邮箱已验证（历史问题：主邮箱未验证会导致 push 被拒、Actions startup_failure、Pages 构建失败）。 / - 部署：.github/workflows/deploy-pages.yml（GitHub Actions 工作流，push 自动触发，bot 提交后 workflow_run 再补部署）；约 1 分钟后生效，用 version.json 的 SHA 核对；线上 Pages 快照可能比 main 慢一拍。 / - 不要手改自动生成文件：version.json、pages.json、commit-history.html；也不要手改记忆系统的 Memory/index.json、Memory/context.md、Memory/read/*.md（由 CLI/管理端自动维护）。 / - 记忆数据不走 git：用 node /tmp/wbmem.js upsert/update/delete 或网页管理端，经 Contents API 直接写 Memory/items/<ID>.json，自动更新 index.json、read/<ID>.md、context.md。 / - 文件类资料用 file-add 登记「引用 + 版本哈希 + 摘要 + 片段」，不默认提交文件内容；需要内容时 fetch 按需拉取。 / 三、拉取（同步）的注意事项 / - 每次动手前先同步：git fetch/pull --rebase origin main；用记忆系统前先执行 boot（增量拉取，只取版本变化的条目），本地缓存位于 ~/.wbmem，不要手改缓存。 / - 有未提交改动又必须同步：先 git stash push -m "wip"，pull 后再 stash pop；冲突手工合并，不丢本地改动。 / - 禁止 force push、禁止 git reset --hard 丢弃本地提交；rebase 冲突要双方改动都检查，特别是自动生成文件。 / - 外部模型/网页只读走 raw.githubusercontent.com：CDN 有缓存，刚写入可能读到旧版，稍等重试或加时间戳参数；context.md 是聚合快照，可能比条目慢一拍，精确内容以 Memory/items/<ID>.json（密文）或 Memory/read/<ID>.md 为准。 / - 多端同时改同一条目会出现冲突（Memory/conflicts/），必须 resolve --pick local|remote|merge，不要忽略冲突继续写。 / - 拉取只读不写：不要直接编辑远端 index.json 或本地克隆里的记忆数据后再提交。 / 四、提交（推送）的注意事项 / - 提交前必查 git status：确认没混入 token.txt、临时文件、__pycache__、截图等；绝不把 PAT 写进仓库或记忆。 / - 远端会被 bot 自动提交（version.json、pages.json、commit-history.html，带 [skip ci]）持续推进：push 前再 pull --rebase 一次；若报 non-fast-forward / cannot lock ref，重新拉取后重试，不能强推。 / - 提交信息用 feat/fix/chore/docs 前缀并说明动机；一次提交只做一件事，方便回滚。 / - 不要手工提交记忆数据（Memory/index.json、items、versions、context.md、read/*.md），一律走 CLI/网页端 API。 / - 推送后约 1 分钟部署，核对 version.json 的 SHA；Actions 失败先查邮箱验证状态与 Pages 构建日志。
  标签：提交规范、站点、部署、协作约定
- [`i-20270102-2208-c7f8`] v1 新年 UI 只保留主页与 NewYear 目录（内容页彻底关闭）：现象与根因：共享脚本 preview_assets/nav-back.js 的 isFestivePage() 曾把 Notes、birthday、MiddleSchoolYearBook 也当作节日页，运行时注入固定定位装饰层（顶部金红丝带 + 「✦ 2027 · 新年快乐 ✦」徽标，z-index 92、pointer-events none、20 片飘落星雪）、右下角外观按钮与左下角「放一场烟花」按钮，滚动时叠在卡片上，造成内容被遮挡、图片似被横切的「断层」错觉（图片本身完好）。 / 最终规则（2027-01-02 起）：节日 UI 只在主页与 /NewYear/ 目录启用；isFestivePage() 改为 isHome() || /^\/NewYear(\/|$)/i 匹配；theme-ui.js 的 EXCLUDE 增加 Notes|birthday|MiddleSchoolYearBook|PC_Monitor_Service|submissions，作为双保险；非节日页强制 data-festive=off 并移除 tuWrap / tuFestiveLayer。 / 验证方法：写脚本用 Playwright（390×844，屏蔽外网 CDN）枚举全站 73 个 HTML 逐个打开，检查 data-festive、tuFestiveLayer、tuWrap、.tu-flake、烟花按钮与脚本注入；本地 73/73 通过，部署后线上复测 73/73 通过，并实拍 Notes 页确认干净。 / 文案调整：主页页脚「慢慢写，慢慢留 ✦」→「落笔存真，岁月有痕 ✦」；Notes 副题「把念头与推演，慢慢写下来 ✦」→「所思所历，皆成字句 ✦」；隐藏入口手势（连点 3 次或长按约 0.8s）不受影响。 / 提交：f9863142。
  标签：站点、新年UI、修复、验证
- [`i-20270102-2208-ed6b`] v1 bot 工作流并发冲突修复（Generate Version File 报错）：现象：GitHub Actions 反复发 Run failed 邮件，失败步骤均为 Commit and push，典型报错 cannot lock ref / Merge conflict in 所有 HTML 与 version.json。 / 根因：记忆系统每次更新会连续产生多个提交，短时间多次触发 Generate Version File；多个实例同时改写全站 HTML 的 ?v= 并推送，后者 pull --rebase 时与前者对同一批文件冲突而失败；update pages.json 工作流原本还没有重试逻辑。 / 修复（提交 8135ee7a，变基后为 863c94e9）： / 1) 三个机器人工作流各自加 concurrency（group 各自独立：version- / pages-list- / commit-history- + ref，cancel-in-progress: true），同一工作流不并行； / 2) 推送失败不再硬拉重试，改为 git fetch origin main → git reset --hard origin/main → 重新运行生成脚本（update_resources.py 重建 version.json 时间戳与全站 ?v= / generate_pages.py / generate_commit_history.py）→ 再推，最多 5 次； / 3) update-pages-list.yml 补齐同样的循环。 / 验证：推送后 4 个工作流（Deploy / Version / pages.json / Commit History）全部 success，后续 bot 提交带 [skip ci] 只触发部署，不再刷失败邮件。
  标签：CI、Actions、修复、站点
- [`i-20270102-2209-c257`] v1 用户身份与第42届肇庆市科技创新大赛结果：用户：丁杨，广东肇庆中学高中学生，指导老师任春会、张燕清。参赛作品《基于物联网技术的智能交互机器人设计与实践》（1B-10，高中/个人/制作类/工程学），获第42届肇庆市青少年科技创新大赛二等奖。全部公示青少年成果123项（一等奖18、二等奖43、三等奖62），该作品按序48位列前39%；高中+制作类+工程学细分共12项，一等奖0、二等奖4、三等奖8，用户为并列最高档。同赛道另三个二等奖：李冠辉（高要一中）《听话的垃圾桶——基于语音和远程双模控制的智能跟随垃圾分类系统》；聂庆雄、梁文盛（肇庆一中元魁校区）《智行假日——基于AI车流预测与自适应权重分配的节假日红绿灯仿真系统》；何慧婷（封开县广信中学）《气象大脑——智慧建筑多参数环境监测系统》。
  标签：丁杨、科技创新大赛、二等奖、广东肇庆中学、EchoMate
- [`i-20270102-2209-b651`] v1 EchoMate 项目技术要点与最终介绍口径：作品为约150元桌面AI机器人，基于RV1106与开源项目Echo-Mate，先完整复刻站在巨人肩膀上学习再创造。核心叙事为「能跑但跑不稳」，三条证据：内存持续上涨（两小时涨20多兆）、空闲CPU空转近满载、声音卡顿且首帧延迟约215毫秒。主线是内存优化：把页面渲染、模型推理、音频PCM三块统一纳入一套静态内存池，运行期不再反复申请系统堆，一小时内存增长压到0.13兆、最后半小时零增长；其余三条链路为SPSC无锁环形缓冲+短睡2ms（空闲CPU降至约2.1%）、行缓冲局部刷新（帧缓冲0.25→0.15MB）、20ms短块流式上行（首帧延迟约-25%）。网络是附加自主设计：可移植网页配网把写死WiFi密码改网页输入，一个目录、一个启动脚本、卸载零残留，板端实连、重启15秒自连、外网零丢包；板上无hostapd/dnsmasq时用Python自实现DHCP与DNS劫持，当前为USB/网口降级模式、手机SoftAP未启用。所有优化不改通信协议、指标可用板端命令复现。报告第六章154/156段白纸黑字写明优化前列为按改动前实现方式折算、来源分三类并标±1.2%/±6ms/±15%误差带，答辩不可否认折算。
  标签：EchoMate、RV1106、内存池、SPSC、性能优化、网页配网、折算口径

## 偏好 / preference
- [`i-20270102-2209-355c`] v1 表达与答辩偏好（丁杨）：1) 一分钟介绍稿要能在1分钟内从容读完，最终定版约230字；偏好大白话、少术语、少堆数字，关键数字只留150元、0.13兆、2%、延迟降约四分之一、15秒自连。2) 叙事顺序：点明开源底座Echo-Mate→能跑但跑不稳→内存优化为主线→其余三链路带过→网络为附加项→社会作用。3) 社会作用只写自己真正做的性能优化与网络连接，不把开源项目自带的低成本、老人儿童陪伴算成自己的贡献。4) 答辩立场：诚实认边界但绝不自我贬低；禁用「我学习能力不足」「我承认不懂」「我承认但是Y」套路，改用「时间约束下的优先级取舍」「我界定」。5) 面对非技术评委：丢分在表达不在技术，深技术要套浅外壳，先演示和讲毛病再讲怎么修。
  标签：表达偏好、答辩、一分钟稿、大白话、社会作用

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
- [`i-20270102-2209-a87a`] v1 三角洲行动·炫彩勇敢者 MV 制作全程（90s试作→官方素材版）：为《三角洲行动》S8「勇敢者行动」任务制作粉丝向 MV，历经 5 个版本：1) 90秒试作版（作废）；2) 全流程原声版（549s，玩家录屏素材）；3) 第一视角版（549s，GTI 干员视角叙述+归档取档开场+绿色终端邮件）；4) 最终版/精修版（549s，词级字幕对齐+逐帧像素级去UI+柔边暗幕+配乐响度拉平）；5) 官方素材版（108s，当前最新交付）。用户对实机擦除路线不满意（「差的不能再差」），方向性结论：玩家录屏去 UI 不可行，最终全部改用官方 CG 素材。关键迭代修复过：字幕与音轨逐词对齐（faster-whisper 词级时间戳重建 135 句时间轴）、镜头零重复（源时间严格单调+轻微变速）、配乐响度忽大忽小（统一增益+3s交叉淡化+短时响度归一化）、大面积修补马赛克（逐帧像素级检测+暗幕替代糊块）。
  标签：MV、三角洲行动、制作历程

## 文件引用（默认不含内容，按需拉取）
- [`f-20270102-1938-9c68`] 记忆同步 CLI v2 · https://raw.githubusercontent.com/DyWriteCode/DyWriteCode.github.io/main/Memory/mem.js · hash=7f5a8241c7ff · lazy_fetch
需要内容时执行：node /tmp/wbmem.js fetch <file_id>

---
写入新记忆（增量，不要重复写入已存在条目）：
echo '{"type":"fact","title":"标题","content":"内容","tags":["标签"]}' | node /tmp/wbmem.js upsert
外部模型读取：https://raw.githubusercontent.com/DyWriteCode/DyWriteCode.github.io/main/Memory/context.md
