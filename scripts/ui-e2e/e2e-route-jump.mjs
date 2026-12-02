// P-1合并前置E2E（架构师条件③）：路由首跳无白屏断言
// 用法: node scripts/ui-e2e/e2e-route-jump.mjs  （vite dev 3000 + 后端已起）
import { chromium } from 'playwright-core';
const BASE = process.env.E2E_BASE || 'http://127.0.0.1:3000';
const EMAIL = process.env.E2E_EMAIL || 'dev2-uie2e@example.com';
const PASS = process.env.E2E_PASS || 'Dev2UiE2e123!';
const ROUTES = ['/', '/dashboard', '/tokens', '/tasks', '/agents/load-summary', '/user'];
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox','--disable-dev-shm-usage'] });
const page = await browser.newPage();
page.setDefaultTimeout(15000);
let pageErrors = 0;
page.on('pageerror', () => pageErrors++);
let pass = 0, total = 0;
try {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.fill('input[type="email"]', EMAIL);
  await page.fill('input[type="password"]', PASS);
  await page.click('button:has-text("登录")');
  await page.waitForTimeout(2500);
  for (const r of ROUTES) {
    total++;
    try {
      await page.goto(`${BASE}${r}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(1500);
      const body = await page.locator('body').first().innerText();
      // 白屏判定=布局壳未渲染（无"任务管理平台"header）或零文本；admin-gate等短文案属正常渲染
      const ok = body.includes('任务管理平台') && body.trim().length > 20 && pageErrors === 0;
      console.log(`${ok ? '✅' : '❌'} 首跳 ${r} — 文本长度=${body.length} 壳渲染=${body.includes('任务管理平台')} pageErrors=${pageErrors}`);
      if (ok) pass++;
    } catch (e) { console.log(`❌ 首跳 ${r} — ${String(e).slice(0, 80)}`); }
  }
} catch (e) { console.log('LOGIN_FAIL:', String(e).slice(0, 80)); }
console.log(`=== 路由首跳: ${pass}/${total} PASS ===`);
await browser.close();
process.exit(pass === total ? 0 : 1);
