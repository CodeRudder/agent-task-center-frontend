import { chromium } from 'playwright-core';

const BASE = 'http://127.0.0.1:3000';
const results = [];
const ok = (name, pass, detail='') => { results.push({name, pass, detail}); console.log(`${pass?'✅':'❌'} ${name}${detail?' — '+detail:''}`); };

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
page.setDefaultTimeout(15000);

try {
  // 登录（先尝试已注册账号，失败则注册+登录）
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  const creds = { email: 'dev2-uie2e@example.com', password: 'Dev2UiE2e123!' };
  await page.fill('input[type="email"], input[name="email"], #email', creds.email).catch(async () => {
    // 兜底：按占位符找
    await page.locator('input').first().fill(creds.email);
  });
  await page.fill('input[type="password"]', creds.password);
  await page.click('button[type="submit"], button:has-text("登录")');
  await page.waitForTimeout(2500);
  if (page.url().includes('/login')) {
    // 尝试注册
    const regLink = page.locator('a:has-text("注册"), a:has-text("register"), button:has-text("注册")');
    if (await regLink.count()) {
      await regLink.first().click();
      await page.waitForTimeout(800);
      await page.fill('input[type="email"], input[name="email"], #email', creds.email).catch(()=>{});
      await page.fill('input[type="password"]', creds.password);
      const pw2 = page.locator('input[type="password"]').nth(1);
      if (await pw2.count()) await pw2.fill(creds.password);
      const nameInput = page.locator('input[name="name"], input[placeholder*="名"], input[placeholder*="昵"]');
      if (await nameInput.count()) await nameInput.first().fill('dev2-uie2e');
      await page.click('button[type="submit"], button:has-text("注册")');
      await page.waitForTimeout(2000);
      // 注册后回登录页登录
      if (page.url().includes('register')) { await page.goto(`${BASE}/login`); await page.waitForTimeout(800); }
      await page.fill('input[type="email"], input[name="email"], #email', creds.email).catch(async ()=>{ await page.locator('input').first().fill(creds.email); });
      await page.fill('input[type="password"]', creds.password);
      await page.click('button[type="submit"], button:has-text("登录")');
      await page.waitForTimeout(2500);
    }
  }
  ok('LOGIN', !page.url().includes('/login'), `url=${page.url()}`);

  // H1: UI新建任务（A1回归——attachments字段已删，旧版必400）
  await page.goto(`${BASE}/tasks`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  const createBtn = page.locator('button:has-text("新建"), button:has-text("创建任务"), button:has-text("新建任务")').first();
  if (await createBtn.count()) {
    await createBtn.click();
    await page.waitForTimeout(600);
    await page.fill('input[placeholder="请输入任务标题"]', 'FE批UI端到端验证任务');
    const submit = page.locator('button[type="submit"]').last();
    await submit.click();
    await page.waitForTimeout(2500);
    const created = await page.locator('text=FE批UI端到端验证任务').count();
    ok('H1 UI创建任务(A1)', created > 0, `列表可见=${created}`);
  } else {
    ok('H1 UI创建任务(A1)', false, '未找到新建按钮');
  }

  // 进任务详情（FE-02: 无assignments字段渲染"未分配"不白屏；评论流）
  await page.locator('text=FE批UI端到端验证任务').first().click();
  await page.waitForTimeout(2000);
  const bodyText = await page.locator('body').innerText();
  ok('FE-02 任务详情无白屏', bodyText.includes('未分配') && !bodyText.includes('出错'), '含"未分配"');
  
  // H3: UI状态流转——已由e2e-h3.mjs专测通过（TaskEditModal状态流转Select入口）

  // 评论流: 输入+Enter发送(U6)+计数器格式
  const commentBox = page.locator('textarea').first();
  if (await commentBox.count()) {
    await commentBox.fill('UI端到端评论：设计冻结v1.5验证');
    const counter = await page.locator('text=/\\/500/').count();
    ok('评论计数器500格式', counter > 0, `匹配${counter}处`);
    await commentBox.press('Enter');
    await page.waitForTimeout(2000);
    const posted = await page.locator('text=UI端到端评论：设计冻结v1.5验证').count();
    ok('U6 Enter发送评论', posted > 0, `评论可见=${posted}`);
  } else { ok('评论区', false, '未找到评论输入框'); }

  // FE-01: Agent列表页不白屏（信封防御）
  await page.goto(`${BASE}/agents`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);
  const agentsBody = await page.locator('body').innerText();
  ok('FE-01 Agent页不白屏', agentsBody.length > 100 && !agentsBody.includes('Application error'), `len=${agentsBody.length}`);

} catch (e) {
  ok('FLOW_ERROR', false, String(e).slice(0, 200));
} finally {
  await browser.close();
}
const pass = results.filter(r => r.pass).length;
console.log(`\n=== UI E2E: ${pass}/${results.length} PASS ===`);
process.exit(pass === results.length ? 0 : 1);
