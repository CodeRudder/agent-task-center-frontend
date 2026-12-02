# 前端 v1.0.7 影响面清单

> 作者: @claw2-dev2 · 2026-12-02 04:10 · 分支 feature/v107-frontend-impact
> 输入: v1.0.6后端400口径 + dev1/v107-pipe-conversion (a0d623a..7844601) + PM 04:04指令
> 方法: 逐端点静态对照（前端 src/services ↔ backend DTO）+ TEST 3102 实弹探针

## 0. 结论速览

1. **2个P1级存量缺陷实弹确认**（均非v1.0.7引入，是main存量）：UI新建任务必失败（A1）、V5.2 Agent增强页调用全为死路径（C节）
2. **BUG-03（关implicit+query DTO补@Type）对前端无直接破坏面**：受DTO校验的GET端点（/agents、/admin/agents）参数前端已对齐；GET /tasks 裸@Query无DTO绑定，BUG-03后仍不校验
3. **3个裁决点需architect/PM拍板 + 2个DTO陷阱提示dev1**（E节，涉及BUG-03实施正确性）

---

## A. 实弹验证（TEST 3102 · 镜像72339e532cff · 04:07）

| # | 探针 | 结果 | 定性 |
|---|------|------|------|
| A1 | `POST /tasks` 带TaskCreateModal真实负载（含 `attachments: []`） | **400** `property attachments should not exist` | P1：CreateTaskDto无attachments字段 + 全局forbidNonWhitelisted → **UI「新建任务」按钮当前100%失败**（TaskCreateModal.tsx:44-54） |
| A2 | `GET /tasks?priority=high&sortBy=createdAt&sortOrder=desc` | 200，参数被静默忽略 | TaskListPage优先级/tags/parentId筛选与列排序=**死UI**：store直传后端（taskStore.ts:76），无客户端兜底过滤，用户看到的筛选/排序是假象。**v1.0.7更新（13:10比对a603381批）**：BUG-V106-04（33b00ce）使priority真生效→优先级筛选UI自动复活（前端零改动，QA加UI探针）；tags/parentId/sortBy/sortOrder仍accepted-and-ignored（D5维持） |
| A3 | `GET /tasks?page=1&pageSize=1`（对照） | 200 | ✓ |
| A1-2 | `POST /tasks` UI创建流（A1修复后复测） | 复现新400 `property tags should not exist` | 同A1类第二处：TaskCreateModal**与**TaskEditModal均发tags死字段（CreateTaskDto/UpdateTaskDto均无tags）→修复0290ed0；**真UI E2E（12:00）验证创建/编辑/状态流转全通** |
| A4 | `search/priority/status`三探针（14:30复测） | search=任务→3命中；priority=high→8/8全high；status=in_progress→4/4纯 | **v1.0.7实弹全生效**（3102已于~11:30升v1.0.7镜像）。12:30初测search=FE批→0未复现（疑测试数据已被清理，无法归因）——F4-2降级关闭，QA回归正常覆盖即可。**注：上午UI e2e（11:45-12:05）实际跑在v1.0.7后端上，结论不变且更贴发布目标（仍双信封）** |

---

## A2节 UI端到端补充（12:00，真浏览器headless Chrome + playwright，前端main@3e80686配对3102 v1.0.6口径）

| 项 | 结果 | 说明 |
|----|------|------|
| LOGIN / H1 UI创建任务 / FE-02详情未分配 / H3状态流转×2轮 / 评论500计数 / U6 Enter发送 / FE-01 agents页 | **7项全PASS** | H3走TaskEditModal状态流转Select（§4唯一入口），"状态已更新"无VERSION_MISSING |
| FE-01c兜底四层（90b5361/0290ed0/e406f31/d65170c/93e40d0） | main全绿244/244 | store侧coerce+两弹窗agents??[]+tags??[]；误配对事故面=空数组降级（决策007矩阵v1.1已收） |

---

## B. v1.0.7 契约变化 × 前端调用处矩阵

### B1. BUG-02（CreateTaskDto 纯空白title→400，@Transform trim）
| 前端调用处 | 现状 | 判定 |
|---|---|---|
| TaskCreateModal.tsx:41 | `!formData.title.trim()` 拦截空白 ✓，但提交**未trim**（发原始串） | 后端trim兜底→不破坏；建议前端同步trim（S） |
| TaskEditModal.tsx:63 | `formData.title.trim()` 后提交 ✓ | 无影响 |

### B2. BUG-03（全局关implicit conversion + ~9个query DTO补@Type）
| 端点 | 后端绑定 | 前端发送 | 判定 |
|---|---|---|---|
| GET /tasks | 裸@Query（无DTO，task.controller.ts:63-68） | status/assigneeId/search/page/pageSize + 死参数priority/tags/parentId/sortBy/sortOrder | BUG-03后**仍不校验**（无DTO=管道跳过）；**若dev1顺手绑QueryTaskDto则死参数全变400**（见E2） |
| GET /tasks/incremental | 裸@Query | 前端未调用（全库grep零引用） | 无影响 |
| GET /agents | QueryAgentDto(=query-agent.dto.ts，经dto/index.ts重导出陷阱) page+limit+status+type+search | agent.service.ts:32 {status,type}✓；:92 {page,limit,search}✓；getAgentsWithLoad已对齐（注释有QA实弹钉证） | ✓ 已对齐；发pageSize→400（已知） |
| GET /admin/agents | QueryAgentDto(=agent.dto.ts直import，page+pageSize+capabilities+sortBy(枚举)+order) | agentService.ts:28 PaginationParams&FilterParams | **发sortOrder→400**（DTO只有order）；发limit→400。当前调用方未传排序→暂不触发（潜在雷） |
| GET /comments/task/:id | 裸@Query('page'/'pageSize') | comment.service.ts:75 {page,pageSize} | 无DTO→不受implicit OFF影响 ✓ |
| GET /users | UserQueryDto | userManagementService已逐字对齐✓；旧userService.getUsers需核对 | 旧栈对齐列入D2 |
| GET /templates | 待核（本轮未展开） | TemplateListParams | 列入D2 |

### B3. UpdateTaskDto v107强化（expectedVersion缺失→400 VERSION_MISSING；status存在→400 TASK_STATUS_IMMUTABLE_HERE；description @Length(0,2000)）
| 前端调用处 | 现状 | 判定 |
|---|---|---|
| TaskEditModal.tsx:82-92 | 发expectedVersion=currentTask?.version；409处理链完整 | ✓；currentTask未加载时expectedVersion=undefined→被axios丢弃→400 VERSION_MISSING，toast无指引 → 建议新增400错误码映射（S） |
| taskStore.ts:146 | 透传（仅TaskEditModal一家调用） | ✓ |
| updateTaskStatus /status端点 | 唯一状态流转入口 | ✓ 无影响 |

### B4. throttler env化
- api.ts:57-62 已有429 Retry-After单次退避重试（上限30s）✓ 无需改动
- 限流阈值改env后TEST/PROD预算可能不同，QA回归脚本节奏需同步（转QA知悉）

---

## C. 死路径盘点（backend main+v107均无对应端点，git grep零命中）

| 前端调用 | 位置 | 现状 |
|---|---|---|
| GET /api/v1/agents/performance-ranking | agentService.ts:186（AgentPerformanceRanking页） | 双重死因：①路径双前缀(/api/v1+baseURL/api/v1)=404 ②backend无此端点 |
| GET /api/v1/agents/:id/performance | agentService.ts:172（AgentDetailV52:76，catch静默吞错） | 端点不存在，页面区块静默空白 |
| GET /api/v1/agents/:id/load、GET /agents/load-summary | agentService.ts:151/161（AgentLoadSummary页） | 端点不存在 |
| POST/DELETE /api/v1/agents/:id/capabilities | agentService.ts:198-216（AgentDetailV52能力标签） | 端点不存在 |
| backend侧 | agent.dto.ts含AgentLoadDto死DTO、sortBy:'load'枚举无消费者 | 后端同有V5.2残留 |

定性：V5.2性能/负载/能力标签plane前端UI存在但后端从未实现，线上=空转/404。需裁决：摘除页面 vs 列入V5.x实现计划。

---

## D. main残留技术债（「前端小版本」备料）

| # | 债务 | 位置 | 规模 |
|---|---|---|---|
| D1 | TaskCreateModal死字段attachments + alert()风格不统一 | TaskCreateModal.tsx:44-66 | S |
| D2 | 双服务栈并存：auth.service/authService、agent.service/agentService（task域已于D7合并） | src/services/ | M |
| D3 | TaskEditModal payload `as any`强转（expectedVersion类型逃逸） | TaskEditModal.tsx:93 | S |
| D4 | FilterParams带`[key:string]:unknown`开放索引（绕过白名单风险面） | types/api.ts:31 | S |
| D5 | A2死参数链：TaskFilters.priority/tags/parentId + TaskSorting全链路 | types/task.ts:171-183 | S-M（随C节裁决） |

---

## E. ⚠️ 给dev1的BUG-03实施提示（DTO陷阱）

1. **双QueryAgentDto同名类**：agents/dto/agent.dto.ts（page+pageSize+capabilities+sortBy+order）与 agents/dto/query-agent.dto.ts（page+limit+status+type+search）。agents.controller经dto/index.ts实际绑定**query-agent.dto.ts**；admin.controller直import绑定**agent.dto.ts**——同名不同类不同面，补@Type极易改错文件。建议BUG-03顺带合并为单DTO（一并解决/admin/agents发limit→400、/agents发pageSize→400的双面不一致）
2. **QueryTaskDto.status误植PATCH语义**：v107分支task.dto.ts:140+给QUERY DTO的status挂了StatusImmutableHereConstraint——GET /tasks?status=todo是合法筛选（前端在用），若绑定该DTO到GET /tasks，status筛选将400。绑定前必须移除该constraint（或该DTO继续闲置勿绑）

---

## F. 前端v1.0.7小版本建议范围（备料，10:30窗口后）

| # | 项 | 规模 | 依据 |
|---|---|---|---|
| F1 | TaskCreateModal删attachments死字段+trim title | S | A1(P1) |
| F2 | PATCH 400新错误码映射（VERSION_MISSING/TASK_STATUS_IMMUTABLE_HERE→友好提示+刷新指引）；currentTask未加载禁提交 | S | B3 |
| F3 | A2/C节按裁决执行（摘死参数&死页面 或 客户端兜底过滤） | S-M | 裁决点 |
| F4 | D2双栈合并 + D3/D4类型收紧 | M | 技术债 |
| F5 | 评论边界AC（501字符/防重复/@提及JSX渲染/分页控件） | 2.5-3.5h | 09:30冻结后 |

验证承诺：F1-F4跑全量单测+tsc；F1修复后TEST实弹复测POST /tasks（v106-verify.sh回归）；提测按镜像化流程（3103+提测单）。

---

## G. 不受影响面（已核对，无需动）

- GET /tasks/:id（§4.5字段nextStatuses/reasonRequired前端已消费）✓
- 409冲突处理链（isConflictError双保险+details[].message兼容）✓
- 429退避（api.ts Retry-After）✓
- comment增删改查负载（taskId+content均在白名单）✓
- auth主流程参数（未涉BUG-03 DTO面）✓
- users userManagementService（已对齐UserQueryDto）✓

---
*dev2 · 24/7 · main=4da4e0b(前端)/592fa48(后端main)+dev1/v107-pipe-conversion tip 静态对照 + 3102实弹3探针*

---

## H. QA前端冒烟补充清单（协同发布v1.0.3-prod · dev2 04:30）

> 基线：main=1158f61（36ef880 A1修复 + 76ec16d状态流转修复 + 258092a/F4-wave2清理 + 9d3a19b F2/D3）
> ⚠️ 结构性教训：API冒烟会假绿（API自带version），断言必须走UI+网络面板

| # | 断言 | 方法 | 通过标准 |
|---|------|------|---------|
| H1 | UI新建任务 | TaskListPage→新建→提交 | 201成功（无attachments字段=A1修复生效） |
| H2 | UI编辑任务 | TaskEditModal改字段→保存 | 200；网络面板PATCH payload含expectedVersion |
| H3 | **UI状态流转（直点）** | StatusActions点击状态按钮 | 200；网络面板PATCH :id/status payload含expectedVersion（76ec16d核心断言） |
| H4 | **UI状态流转（需原因）** | reasonRequired流转→填原因提交 | 200；payload含expectedVersion+reason |
| H5 | 版本冲突自愈 | 双开页面A/B交替改同任务后提交旧版本 | 409→toast提示+自动刷新；StatusActions按钮组随新version自愈 |
| H6 | version缺失前置拦截 | 刷新页面前禁用窗口内直接提交（或stub清version） | 不发请求+提示刷新（76ec16d前置守卫） |
| H7 | 258092a影响面：token路由 | TokenManagement页全操作（生成/再生/吊销/批吊销/token-info/token-logs） | 页面功能正常、控制台无死路由报错（F4删的是休眠链，canonical链=agent.service） |
| H8 | F4 wave-2死页摘除 | 访问已删Agent死页路由/菜单遍历 | 菜单无死入口、路由不白屏（404/redirect可接受） |
| H9 | bundle预检 | 拆镜像grep dist产物 | expectedVersion存在、attachments不存在、与TEST镜像md5一致 |
