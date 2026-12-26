import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const EMPTY_STYLE_ID = '\0virtual:empty-style';

const ignoreStylesPlugin = {
  name: 'ignore-styles-in-tests',
  enforce: 'pre',
  resolveId(source) {
    if (/\.(scss|sass|css)$/.test(source)) {
      return EMPTY_STYLE_ID;
    }
  },
  load(id) {
    if (id === EMPTY_STYLE_ID) {
      return 'export default {};';
    }
  },
};

export default defineConfig({
  plugins: [ignoreStylesPlugin, react()],
  test: {
    environment: 'node',
    setupFiles: ['./test/setup.js'],
    include: ['test/**/*.test.{js,jsx}'],
  },
});
