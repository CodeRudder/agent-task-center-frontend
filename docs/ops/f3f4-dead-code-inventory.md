# F3/F4 死代码盘点清单（dev2，12:20，证据级）

## F3 候选（前端死UI/死代码）
| # | 对象 | 证据 | 风险 |
|---|------|------|------|
| F3-1 | StatusActions.tsx 孤儿组件 | 全库无页面/组件引用（仅test+Task/index barrel）；grep src/pages=0命中 | 零风险可删，测试同删 |
| F3-2 | 两弹窗tags标签UI | UI仍在但payload已不发tags（A1-2）；用户输入标签静默丢弃 | 中：输入误导性，建议UI移除或注明待后端支持 |
| F3-3 | TaskListPage parentId/tags筛选残留 | 实际接setFilters仅search/status/priority | 低：代码注释级清理 |

## F4 候选（服务栈/接口面）
| # | 对象 | 证据 | 风险 |
|---|------|------|------|
| F4-1 | ~~撤销~~ TokenManagement本地agents直取 | 复核为有意设计：走getTokenAgents独立端点+fetch-all跨页筛选语义（50页硬顶注释），与store.agents（agents端点）非同源，不通用 | 无需动作；裸map在items兜底后安全（架构师已核） |
| F4-2 | ~~降级为观察项~~（14:30复核）：**3102已升v1.0.7后端**（镜像v1.0.7 Up3h≈11:30起）——实测search=任务→3命中（生效）、priority=high→8/8全high（BUG-V106-04真生效）、status=in_progress→4/4全in_progress；12:30的search=FE批→0未复现（测试数据已被清理无法归因，疑数据态/瞬态） | v1.0.7三探针14:30实测 | 已关闭：search/priority/status过滤v1.0.7实弹全生效；dev1无需额外动作，QA回归正常覆盖即可 |

## 性能积压（14:20 build量化，非阻塞）
| # | 项 | 数据 | 建议 |
|---|-----|------|------|
| P-1 | 主bundle 1.44MB(gzip前)/~500kB+ gzip后告警 | vite build: index js 1435kB minified | 路由级React.lazy代码分割（antd/icons为大头）；下版本优化项，需排期裁决 |
