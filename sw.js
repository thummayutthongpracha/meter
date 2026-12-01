// Service Worker: เก็บไฟล์ไว้ในเครื่อง เพื่อให้เปิดมิเตอร์ได้แม้เน็ตไม่ดี / ไม่มีเน็ต
// เมื่อแก้ไขไฟล์แล้วอัปขึ้น GitHub ใหม่ ให้เปลี่ยนเลขเวอร์ชันนี้ เพื่อให้มือถือโหลดของใหม่
const CACHE_VERSION = 'taxi-meter-v2';

const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

// ไฟล์จาก CDN ภายนอก (Tailwind, QRCode.js, Google Fonts)
const CDN_URLS = [
  'https://cdn.tailwindcss.com',
  'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_VERSION);
    await cache.addAll(APP_SHELL);
    // ไฟล์ CDN: ถ้าโหลดไม่สำเร็จก็ไม่เป็นไร จะเก็บอีกครั้งตอนใช้งานจริง
    await Promise.all(CDN_URLS.map(async (url) => {
      try {
        const res = await fetch(url, { mode: 'no-cors' });
        await cache.put(url, res);
      } catch (e) { /* ignore */ }
    }));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

// กลยุทธ์ stale-while-revalidate: ตอบจากแคชทันที แล้วอัปเดตแคชเบื้องหลังเมื่อมีเน็ต
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_VERSION);
    const cached = await cache.match(req, { ignoreSearch: req.mode === 'navigate' });

    const network = fetch(req).then((res) => {
      // เก็บทั้ง response ปกติ และ opaque (ไฟล์ข้ามโดเมนจาก CDN / ฟอนต์)
      if (res && (res.ok || res.type === 'opaque')) {
        cache.put(req, res.clone()).catch(() => {});
      }
      return res;
    }).catch(() => null);

    if (cached) {
      event.waitUntil(network);
      return cached;
    }

    const res = await network;
    if (res) return res;

    // ไม่มีเน็ตและไม่มีในแคช: ถ้าเป็นการเปิดหน้า ให้ส่งหน้าแอปหลักกลับไป
    if (req.mode === 'navigate') {
      const shell = await cache.match('./index.html');
      if (shell) return shell;
    }
    return new Response('', { status: 504, statusText: 'Offline' });
  })());
});
