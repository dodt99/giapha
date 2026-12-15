/** Chạy trước `npm run deploy`: dừng lại sớm nếu cấu hình còn thiếu (xem deploy-checks.ts). */
import { readFileSync } from 'node:fs';
import { deployProblems } from './deploy-checks.ts';

const problems = deployProblems(readFileSync('wrangler.jsonc', 'utf8'));
if (problems.length > 0) {
  console.error(
    ['Chưa deploy được:', ...problems.map((p) => `  • ${p}`), 'Xem docs/huong-dan-trien-khai.md'].join('\n'),
  );
  process.exit(1);
}
