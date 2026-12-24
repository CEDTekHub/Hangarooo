/** Optional: your own PeerJS server for classroom mode, set as `peerServer` in firebase-config.js. Leave it out to use the free public one. */
export const peerServer = await import('../firebase-config.js').then(m => m.peerServer ?? null, () => null);
