import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

const sharedConfig = {
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './'),
      '@digitalcanopy/ui/web': path.resolve(__dirname, './node_modules/@digitalcanopy/ui/src/web.ts'),
      '@digitalcanopy/ui/modal-manager': path.resolve(__dirname, './node_modules/@digitalcanopy/ui/src/components/Modal/modalManager.ts'),
      '@digitalcanopy/ui/tokens': path.resolve(__dirname, './node_modules/@digitalcanopy/ui/src/tokens/index.ts'),
      '@digitalcanopy/ui': path.resolve(__dirname, './node_modules/@digitalcanopy/ui/src/index.ts'),
      '@digitalcanonpy/ui': path.resolve(__dirname, './node_modules/@digitalcanopy/ui/src/index.ts'),
      'react': path.resolve(__dirname, './node_modules/react'),
      'react-dom': path.resolve(__dirname, './node_modules/react-dom'),
      'react-native': 'react-native-web',
    },
  },
};

export default defineConfig({
  ...sharedConfig,
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          include: ['tests/**/*.test.ts', 'lib/__tests__/**/*.test.ts'],
          exclude: ['tests/lib/soundscape.test.ts'],
          environment: 'node',
          globals: true,
          setupFiles: ['./tests/setup.ts'],
          css: false,
          testTimeout: 15000,
        },
      },
      {
        test: {
          name: 'dom',
          include: ['tests/**/*.test.tsx', 'tests/lib/soundscape.test.ts'],
          environment: 'jsdom',
          globals: true,
          setupFiles: ['./tests/setup.ts'],
          css: false,
          testTimeout: 15000,
        },
      },
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      include: [
        'lib/crypto.ts',
        'lib/nfcAuth.ts',
        'lib/cacheEngine.ts',
        'lib/inventoryLock.ts',
        'lib/databaseContracts.ts',
        'lib/geohash.ts',
        'lib/stickerMath.ts',
        'lib/pointLedger.ts',
        'lib/cloudflare.ts',
        'store/useCozyStore.ts',
        'app/actions/peerActions.ts',
        'app/actions/supportActions.ts',
        'app/actions/waterfallActions.ts',
        'app/actions/notificationActions.ts',
        'components/PeerSupportDrawer.tsx',
        'components/PeerSupportSheet.tsx',
        'components/DollhouseMailbox.tsx',
        'components/AnchorBuddyModal.tsx',
        'components/PorchHoldingPen.tsx',
        'components/NoticeModal.tsx',
      ],
      thresholds: {
        lines: 85,
        branches: 80,
        functions: 85,
        statements: 85,
      },
    },
  },
});
