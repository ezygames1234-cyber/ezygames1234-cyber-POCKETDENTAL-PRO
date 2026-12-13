"use strict";

const { randomBytes, scryptSync } = require("node:crypto");

const CURRENT_PASSWORD_HASH_VERSION = 2;
const PROFILES = Object.freeze({
  1: Object.freeze({ N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }),
  2: Object.freeze({ N: 32768, r: 8, p: 1, maxmem: 128 * 1024 * 1024 })
});

function hashPassword(password, salt, version = CURRENT_PASSWORD_HASH_VERSION) {
  if (typeof password !== "string" || password.length > 128) throw new Error("Password input is invalid.");
  if (!Buffer.isBuffer(salt) || salt.length !== 16) throw new Error("Password salt must be 16 random bytes.");
  const profile = PROFILES[version];
  if (!profile) throw new Error("Local password hash version is unsupported.");
  return scryptSync(password, salt, 64, profile);
}

function createPasswordHash(password, version = CURRENT_PASSWORD_HASH_VERSION) {
  if (typeof password !== "string" || password.length < 12 || password.length > 128) throw new Error("Password must be 12–128 characters.");
  const salt = randomBytes(16);
  return { salt: salt.toString("hex"), hash: hashPassword(password, salt, CURRENT_PASSWORD_HASH_VERSION).toString("hex"), version: CURRENT_PASSWORD_HASH_VERSION };
}

module.exports = { CURRENT_PASSWORD_HASH_VERSION, createPasswordHash, hashPassword };
