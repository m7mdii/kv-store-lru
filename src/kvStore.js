const fs = require("fs");
const path = require("path");

class Node {
  constructor(key, value, expiresAt = null) {
    this.key = key;
    this.value = value;
    this.expiresAt = expiresAt;
    this.prev = null;
    this.next = null;
  }
}

class KvStore {
  constructor({ capacity = 100, walPath = null } = {}) {
    if (!Number.isInteger(capacity) || capacity <= 0) {
      throw new Error("Capacity must be a positive integer");
    }
    this.capacity = capacity;
    this.walPath = walPath;
    this.map = new Map();
    // head = Most Recently Used (MRU), tail = Least Recently Used (LRU)
    this.head = null;
    this.tail = null;
    this.stats = {
      hits: 0,
      misses: 0,
      evictions: 0
    };

    if (this.walPath) {
      this._recoverFromWal();
    }
  }

  _isExpired(node, now = Date.now()) {
    return node.expiresAt !== null && now >= node.expiresAt;
  }

  _removeNode(node) {
    if (!node) return;
    if (node.prev) {
      node.prev.next = node.next;
    } else {
      this.head = node.next;
    }

    if (node.next) {
      node.next.prev = node.prev;
    } else {
      this.tail = node.prev;
    }

    node.prev = null;
    node.next = null;
  }

  _insertAtHead(node) {
    node.prev = null;
    node.next = this.head;

    if (this.head) {
      this.head.prev = node;
    }
    this.head = node;

    if (!this.tail) {
      this.tail = node;
    }
  }

  _promote(node) {
    if (this.head === node) return;
    this._removeNode(node);
    this._insertAtHead(node);
  }

  _evictLru() {
    if (!this.tail) return;
    const evicted = this.tail;
    this._removeNode(evicted);
    this.map.delete(evicted.key);
    this.stats.evictions += 1;
  }

  _appendWal(entry) {
    if (!this.walPath) return;
    fs.mkdirSync(path.dirname(path.resolve(this.walPath)), { recursive: true });
    fs.appendFileSync(this.walPath, JSON.stringify(entry) + "\n", "utf8");
  }

  _recoverFromWal() {
    if (!fs.existsSync(this.walPath)) return;
    const lines = fs.readFileSync(this.walPath, "utf8").split("\n").filter(Boolean);
    for (const line of lines) {
      const entry = JSON.parse(line);
      if (entry.op === "SET") {
        this._setInternal(entry.key, entry.value, entry.expiresAt ?? null);
      } else if (entry.op === "DEL") {
        this._deleteInternal(entry.key);
      }
    }
  }

  _setInternal(key, value, expiresAt) {
    if (this.map.has(key)) {
      const existing = this.map.get(key);
      existing.value = value;
      existing.expiresAt = expiresAt;
      this._promote(existing);
      return;
    }

    if (this.map.size >= this.capacity) {
      this._evictLru();
    }

    const node = new Node(key, value, expiresAt);
    this.map.set(key, node);
    this._insertAtHead(node);
  }

  _deleteInternal(key) {
    const node = this.map.get(key);
    if (!node) return false;
    this._removeNode(node);
    this.map.delete(key);
    return true;
  }

  set(key, value, ttlMs = null) {
    const expiresAt = typeof ttlMs === "number" && ttlMs > 0 ? Date.now() + ttlMs : null;
    this._setInternal(key, value, expiresAt);
    this._appendWal({ op: "SET", key, value, expiresAt });
  }

  get(key) {
    const node = this.map.get(key);
    if (!node) {
      this.stats.misses += 1;
      return null;
    }

    if (this._isExpired(node)) {
      this._deleteInternal(key);
      this._appendWal({ op: "DEL", key });
      this.stats.misses += 1;
      return null;
    }

    this._promote(node);
    this.stats.hits += 1;
    return node.value;
  }

  delete(key) {
    const deleted = this._deleteInternal(key);
    if (deleted) {
      this._appendWal({ op: "DEL", key });
    }
    return deleted;
  }

  size() {
    return this.map.size;
  }

  getStats() {
    return { ...this.stats };
  }
}

module.exports = { KvStore };
