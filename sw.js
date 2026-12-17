'use strict';
// Retire the offline worker for existing installations without clearing
// downloaded books or the reader's saved positions and preferences.
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.registration.unregister()));
