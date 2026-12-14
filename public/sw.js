// Minimal Level-1 PWA Service Worker for installability.
// Intentionally avoids caching dynamic Next.js RSC / Supabase auth responses.

self.addEventListener("install", () => {
  self.skipWaiting()
})

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim())
})
