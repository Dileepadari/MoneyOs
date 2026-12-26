import { defineConfig } from 'vitest/config';
import path from 'path';

// Only lib/ is tested here: it is pure logic, so no DOM is needed. TZ is pinned
// because due dates are local days, and a CI runner sits in UTC while
// the people using this do not.
process.env.TZ = 'Asia/Kolkata';

export default defineConfig({
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
  resolve: { alias: { '@': path.resolve(__dirname, './src') } },
});
