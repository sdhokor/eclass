/* 신동호국어 e클래스 서비스 워커
 * - 앱 쉘(index.html·manifest·아이콘 등 같은 출처 정적 파일): Network-First (항상 최신 우선, 오프라인 시 캐시 fallback)
 * - script.google.com API, Google 로그인, 유튜브 등 다른 출처 요청과 .mp3 오디오 스트리밍은 가로채지 않고 그대로 통과
 */
var CACHE_NAME = 'eclass-shell-v38';
var SHELL_PATHS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './privacy.html',
  './assets/logo.png',
  './assets/lab-icon-192.png',
  './assets/lab-icon-512.png',
  './assets/lab-touch-icon.png',
  './assets/lab-cover-512.png',
  './assets/fonts/PretendardVariable.woff2'   /* v38: Pretendard 단일 고딕체 — 오프라인 캐시 */
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      // 개별 파일을 하나씩 캐시해 한 파일이 실패해도 나머지는 남긴다
      return Promise.all(SHELL_PATHS.map(function (path) {
        return fetch(new Request(path, { cache: 'no-cache' }))
          .then(function (res) { if (res && res.ok) return cache.put(path, res); })
          .catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        return key === CACHE_NAME ? null : caches.delete(key);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

function isShellRequest(request, url) {
  if (request.method !== 'GET') return false;
  if (url.origin !== self.location.origin) return false;          // script.google.com API, Google 로그인, 유튜브 등은 통과
  if (/\.mp3$/i.test(url.pathname)) return false;                 // 오디오 스트리밍은 가로채지 않음
  if (request.headers.get('range')) return false;                 // 부분 요청(Range)도 그대로 통과
  return true;
}

self.addEventListener('fetch', function (event) {
  var request = event.request;
  var url;
  try { url = new URL(request.url); } catch (e) { return; }
  if (!isShellRequest(request, url)) return;                      // 브라우저 기본 동작으로 통과

  event.respondWith(
    fetch(request, { cache: 'no-cache' })
      .then(function (response) {
        if (response && response.ok && response.type === 'basic') {
          var copy = response.clone();
          caches.open(CACHE_NAME).then(function (cache) {
            cache.put(request, copy).catch(function () {});
          });
        }
        return response;
      })
      .catch(function () {
        return caches.match(request).then(function (hit) {
          if (hit) return hit;
          if (request.mode === 'navigate') {
            return caches.match('./index.html').then(function (fallback) {
              if (fallback) return fallback;
              return offlineResponse();
            });
          }
          return offlineResponse();
        });
      })
  );
});

function offlineResponse() {
  return new Response('오프라인 상태입니다. 네트워크에 연결한 뒤 다시 시도해 주세요.', {
    status: 503,
    statusText: 'Offline',
    headers: { 'Content-Type': 'text/plain; charset=utf-8' }
  });
}
