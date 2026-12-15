"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const { CURRENT_PASSWORD_HASH_VERSION, createPasswordHash, hashPassword } = require("../src/password-hash.cjs");

test("new password hashes use version 2 and a fresh 16-byte salt", () => {
  const credentials = createPasswordHash("Synthetic-Password-123");
  assert.equal(credentials.version, CURRENT_PASSWORD_HASH_VERSION);
  assert.equal(credentials.version, 2);
  assert.equal(credentials.salt.length, 32);
  assert.equal(credentials.hash.length, 128);
  assert.notEqual(credentials.salt, createPasswordHash("Synthetic-Password-123").salt);
  const legacy = createPasswordHash("Synthetic-Password-123", 1);
  assert.equal(legacy.version, 1);
  assert.equal(hashPassword("Synthetic-Password-123", Buffer.from(legacy.salt, "hex"), legacy.version).toString("hex"), legacy.hash);
  assert.throws(() => createPasswordHash("Synthetic-Password-123", 99), /version is unsupported/);
});

test("legacy and current password profiles verify independently", () => {
  const salt = randomBytes(16);
  const legacy = hashPassword("Synthetic-Password-123", salt, 1);
  const current = hashPassword("Synthetic-Password-123", salt, 2);
  assert.equal(hashPassword("Synthetic-Password-123", salt, 1).toString("hex"), legacy.toString("hex"));
  assert.equal(hashPassword("Synthetic-Password-123", salt, 2).toString("hex"), current.toString("hex"));
  assert.notEqual(legacy.toString("hex"), current.toString("hex"));
});

test("password hashing rejects invalid salts, unsupported versions and oversized inputs", () => {
  assert.throws(() => hashPassword("password", Buffer.alloc(8), 2), /16 random bytes/);
  assert.throws(() => hashPassword("password", randomBytes(16), 99), /version is unsupported/);
  assert.throws(() => hashPassword("x".repeat(129), randomBytes(16), 2), /input is invalid/);
  assert.throws(() => createPasswordHash("short"), /12–128 characters/);
});
