/* 당구 클립 학습장 — 기본 오프라인 캐시 서비스워커
   - 앱 껍데기(index.html, manifest, 아이콘)는 캐시해서 오프라인에서도 열림
   - data/ 아래(clips.json, videos/)는 캐시하지 않고 항상 네트워크에서 최신을 읽음
   - 영상 Range 요청은 건드리지 않고 그대로 통과시킴 */
const CACHE = 'billiard-unified-v2';
const CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './icon-512-maskable.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(CORE))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;
  if (req.headers.get('range')) return;                 // 영상 부분 요청은 그대로 네트워크로
  if (url.pathname.indexOf('/data/') !== -1) return;    // data/ 는 항상 최신을 읽음

  // 화면 이동(navigation): 항상 네트워크에서 최신 index.html을 받아옴(HTTP 캐시도 재검증),
  // 오프라인일 때만 캐시된 index.html 사용
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req, { cache: 'no-cache' }).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./index.html', copy)).catch(() => {});
        }
        return res;
      }).catch(() => caches.match('./index.html').then((hit) => hit || caches.match('./')))
    );
    return;
  }

  // 정적 자원: 캐시 우선, 없으면 네트워크
  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => Response.error());
    })
  );
});
