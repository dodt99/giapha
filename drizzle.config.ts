import { defineConfig } from 'drizzle-kit';

// Sinh migration SQL vào thư mục migrations/ để wrangler áp dụng:
//   npx drizzle-kit generate --name <tên>
export default defineConfig({
  dialect: 'sqlite',
  schema: './src/worker/db/schema.ts',
  out: './migrations',
});
