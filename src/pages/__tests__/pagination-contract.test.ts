/**
 * v1.0.22-prep FE项：分页pageSizeOptions契约防漂移回归测试（PM 04:06裁定令）
 *
 * 背景（ff0914c已落三处钉+UserTable既有钉，本测试将四处契约入测试资产防回退）：
 * - UserManagementPage(UserTable)/TaskTemplates/TokenManagement/AgentLoadSummary
 *   四处统一显式 pageSizeOptions=[10,20,50,100]
 * - 后端v1.0.21 C2口径：pageSize>100钳制=100 → FE任何选项不得>100（防UI存值超界崩页）
 * - 契约不随antd组件库默认值漂移（v6.3.1默认恰为[10,20,50,100]，升级不得静默改变）
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import path from 'node:path';

// vitest按仓库根为cwd（package.json script）；jsdom环境import.meta.url非file scheme故不采用
const SRC_ROOT = path.resolve(process.cwd(), 'src');
const PAGES_ROOT = path.join(SRC_ROOT, 'pages');

/** 四处钉定文件（相对src/pages），对应PM裁定四处清单 */
const PINNED_SITES: ReadonlyArray<{ file: string; label: string }> = [
  { file: 'user/components/UserTable.tsx', label: 'UserManagementPage(UserTable)' },
  { file: 'TaskTemplates/index.tsx', label: 'TaskTemplates' },
  { file: 'TokenManagement/index.tsx', label: 'TokenManagement' },
  { file: 'AgentLoadSummary/index.tsx', label: 'AgentLoadSummary' },
];

const PINNED_OPTIONS = [10, 20, 50, 100];

function collectTsxFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) {
      out.push(...collectTsxFiles(full));
    } else if (name.endsWith('.tsx')) {
      out.push(full);
    }
  }
  return out;
}

/** 提取源码中所有 pageSizeOptions: [...] 字面量 */
function extractPageSizeOptions(source: string): number[][] {
  const results: number[][] = [];
  const re = /\bpageSizeOptions\s*:\s*\[([^\]]*?)\]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) {
    const nums = m[1]
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0)
      .map((s) => Number(s));
    if (nums.some((n) => !Number.isFinite(n))) continue; // 非字面量数组（如展开变量）不纳入
    results.push(nums);
  }
  return results;
}

describe('pagination pageSizeOptions contract', () => {
  it('should_resolve_repo_layout_when_suite_runs_from_project_root', () => {
    expect(existsSync(PAGES_ROOT), 'PAGES_ROOT不存在——请从FE仓库根运行vitest').toBe(true);
  });

  it('should_pin_all_four_sites_to_10_20_50_100_when_page_declares_pagination', () => {
    for (const { file, label } of PINNED_SITES) {
      const source = readFileSync(path.join(PAGES_ROOT, file), 'utf-8');
      const found = extractPageSizeOptions(source);
      expect(found.length, `${label} 应显式声明pageSizeOptions（禁靠antd默认值）`).toBeGreaterThan(0);
      for (const options of found) {
        expect(
          [...options].sort((a, b) => a - b),
          `${label} pageSizeOptions应为[10,20,50,100]`,
        ).toEqual(PINNED_OPTIONS);
      }
    }
  });

  it('should_reject_any_pagesize_option_above_100_when_any_page_declares_options', () => {
    const offenders: string[] = [];
    for (const file of collectTsxFiles(PAGES_ROOT)) {
      for (const options of extractPageSizeOptions(readFileSync(file, 'utf-8'))) {
        if (options.some((n) => n > 100)) {
          offenders.push(`${path.relative(SRC_ROOT, file)}: [${options.join(',')}]`);
        }
      }
    }
    expect(offenders, `发现>100选项（与BE C2钳制口径冲突）: ${offenders.join('; ')}`).toEqual([]);
  });
});
