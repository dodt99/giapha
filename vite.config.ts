import { cloudflare } from '@cloudflare/vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type PluginOption } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

/** Service worker và manifest chỉ dành cho phần giao diện, không áp cho bản build của Worker. */
const clientOnly = (plugins: PluginOption[]): PluginOption[] =>
  plugins.map((p) =>
    p && typeof p === 'object' && 'name' in p ? { ...p, applyToEnvironment: (env) => env.name === 'client' } : p,
  );

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    cloudflare(),
    ...clientOnly(
      VitePWA({
        // Có bản mới thì hỏi người dùng trước khi tải lại, tránh mất phần đang nhập dở
        registerType: 'prompt',
        // Tự gắn link manifest vào index.html; đăng ký service worker trong mã (useRegisterSW)
        injectRegister: false,
        // Icon và favicon đã có trong globPatterns bên dưới
        includeManifestIcons: false,
        manifest: {
          id: '/',
          name: 'Gia phả',
          short_name: 'Gia phả',
          description: 'Gia phả dòng họ: phả đồ, hồ sơ từng người, ngày giỗ âm lịch.',
          lang: 'vi',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          orientation: 'any',
          background_color: '#fafaf9',
          theme_color: '#fafaf9',
          icons: [
            { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          // Phần khung của app (HTML, JS, CSS, icon, phông chữ) lưu sẵn để mở được khi không có mạng
          globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
          navigateFallback: '/index.html',
          // API, đăng nhập Google và link lịch luôn đi thẳng tới Worker
          navigateFallbackDenylist: [/^\/api\//, /^\/cal\//],
          cleanupOutdatedCaches: true,
          // Gói JS chính hơn 500 kB (mặc định giới hạn 2 MiB, để rộng hơn cho chắc)
          maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        },
      }),
    ),
  ],
});
