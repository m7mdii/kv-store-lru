const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { KvStore } = require("../src/kvStore");

function createTempWal(name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kv-wal-"));
  return path.join(dir, name);
}

test("evicts least recently used entry when capacity is exceeded", () => {
  const store = new KvStore({ capacity: 2 });
  store.set("a", 1);
  store.set("b", 2);

  // Access "a" so "b" becomes least recently used
  assert.equal(store.get("a"), 1);

  // Insert "c" -> should evict "b"
  store.set("c", 3);
  assert.equal(store.get("b"), null);
  assert.equal(store.get("a"), 1);
  assert.equal(store.get("c"), 3);
  assert.equal(store.getStats().evictions, 1);
});

test("expires keys after TTL", async () => {
  const store = new KvStore({ capacity: 10 });
  store.set("session", "abc", 30);
  assert.equal(store.get("session"), "abc");

  await new Promise((resolve) => setTimeout(resolve, 45));
  assert.equal(store.get("session"), null);
  assert.equal(store.size(), 0);
});

test("recovers state from Write-Ahead Log after restart", () => {
  const walFile = createTempWal("store.wal");

  const store1 = new KvStore({ capacity: 5, walPath: walFile });
  store1.set("user:1", { name: "Ali" });
  store1.set("user:2", { name: "Sara" });
  store1.delete("user:1");

  // Simulate process restart by loading a new KvStore from the same WAL
  const store2 = new KvStore({ capacity: 5, walPath: walFile });
  assert.equal(store2.get("user:1"), null);
  assert.deepEqual(store2.get("user:2"), { name: "Sara" });
});
