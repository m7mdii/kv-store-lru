# kv-store-lru

![CI](https://github.com/m7mdii/kv-store-lru/actions/workflows/ci.yml/badge.svg)

An in-memory key-value store built with Node.js featuring `O(1)` LRU eviction (doubly linked list + hash map), key expiration (`TTL`), hit/miss/eviction metrics, and Write-Ahead Log (`WAL`) state recovery.

## Features
- **O(1) LRU Cache:** Evicts the least recently used entry when capacity is reached.
- **TTL Support:** Automatically expires keys after their time-to-live window.
- **Write-Ahead Log (WAL):** Persists `SET` and `DEL` operations to recover state on restart.
- **Metrics:** Tracks `hits`, `misses`, and `evictions`.

## Run Tests
```bash
npm test
