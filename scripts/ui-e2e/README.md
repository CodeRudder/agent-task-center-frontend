# UI 真浏览器端到端探针（dev2，2026-12-02）

playwright-core + 系统 Chrome headless，零新增依赖（playwright-core 需临时安装）。

## 用法
```bash
npm i -D playwright-core   # 或临时目录安装
node scripts/ui-e2e/ui-e2e.mjs    # 7项主套件（登录/创建/详情/评论/agents页）
node scripts/ui-e2e/e2e-h3.mjs    # H3状态流转专项（TaskEditModal状态流转Select→/status端点）
```

## 前置
- vite dev（默认3000，proxy指向目标后端）
- 环境变量改脚本内常量：BASE/账号/密码（现为3102口径dev2-uie2e）

## 探针面（v1.0.6口径7/7 PASS基线，12:00）
LOGIN / H1 UI创建任务(A1) / FE-02任务详情未分配 / H3状态流转(expectedVersion) / 评论500计数 / U6 Enter发送 / FE-01 agents页不白屏

## 已知注意
- 登录失败计数锁423：单次运行1次登录，勿连跑（~2-3分钟冷却）
- 测试数据残留：3102上"FE批UI端到端验证任务"×N（QA可清）
