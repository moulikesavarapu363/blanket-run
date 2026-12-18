import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSeedData } from './seedData.js';
import { env } from '../config/env.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../../data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

const TABLE_KEYS = {
  [env.tables.users]: ['userId'],
  [env.tables.collectionPoints]: ['collectionPointId'],
  [env.tables.shelters]: ['shelterId'],
  [env.tables.inventory]: ['collectionPointId', 'transactionId'],
  [env.tables.shelterRequests]: ['requestId'],
  [env.tables.volunteerClaims]: ['claimId'],
  [env.tables.deliveries]: ['deliveryId'],
  [env.tables.notifications]: ['recipientScope', 'notificationId']
};

/**
 * Local atomic store simulating Amazon DynamoDB DocumentClient operations,
 * including ConditionExpressions and TransactWriteCommand atomicity.
 */
class LocalAtomicStore {
  constructor() {
    this.lockQueue = Promise.resolve();
    this.persistToDisk = process.env.DISABLE_DISK_PERSIST !== 'true';
    this.data = this._loadInitial();
  }

  _loadInitial() {
    if (!this.persistToDisk) {
      return createSeedData();
    }
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {
      // Fall back to fresh seed data if file unreadable
    }
    const seed = createSeedData();
    this._save(seed);
    return seed;
  }

  _save(state = this.data) {
    if (!this.persistToDisk) return;
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DB_FILE, JSON.stringify(state, null, 2), 'utf8');
  }

  reset(customData = null) {
    this.data = customData || createSeedData();
    this._save(this.data);
  }

  /**
   * Serializes writes cleanly just like DynamoDB serializable transactions,
   * guaranteeing concurrent async requests never interleave read-modify-write.
   */
  _withLock(fn) {
    const run = this.lockQueue.then(() => fn());
    this.lockQueue = run.catch(() => {});
    return run;
  }

  _matchKey(item, key, tableName) {
    const keyFields = TABLE_KEYS[tableName] || Object.keys(key);
    return keyFields.every((k) => item[k] === key[k]);
  }

  _clone(val) {
    return JSON.parse(JSON.stringify(val));
  }

  async get({ TableName, Key }) {
    const rows = this.data[TableName] || [];
    const found = rows.find((item) => this._matchKey(item, Key, TableName));
    return { Item: found ? this._clone(found) : undefined };
  }

  async scan({ TableName, FilterExpression, ExpressionAttributeNames, ExpressionAttributeValues }) {
    const rows = (this.data[TableName] || []).map((r) => this._clone(r));
    if (!FilterExpression) {
      return { Items: rows, Count: rows.length };
    }
    const filtered = rows.filter((item) =>
      this._evaluateCondition(item, FilterExpression, ExpressionAttributeNames, ExpressionAttributeValues)
    );
    return { Items: filtered, Count: filtered.length };
  }

  async query({ TableName, KeyConditionExpression, FilterExpression, ExpressionAttributeNames, ExpressionAttributeValues }) {
    // Supports equality queries on partition key or GSI attributes plus optional FilterExpression
    const combinedFilter = [KeyConditionExpression, FilterExpression].filter(Boolean).join(' AND ');
    return this.scan({
      TableName,
      FilterExpression: combinedFilter || undefined,
      ExpressionAttributeNames,
      ExpressionAttributeValues
    });
  }

  async put(params) {
    return this._withLock(() => {
      const snapshot = this._clone(this.data);
      try {
        this._applyPut(snapshot, params);
        this.data = snapshot;
        this._save();
        return {};
      } catch (err) {
        throw err;
      }
    });
  }

  async update(params) {
    return this._withLock(() => {
      const snapshot = this._clone(this.data);
      const updated = this._applyUpdate(snapshot, params);
      this.data = snapshot;
      this._save();
      return { Attributes: this._clone(updated) };
    });
  }

  async delete({ TableName, Key }) {
    return this._withLock(() => {
      const rows = this.data[TableName] || [];
      this.data[TableName] = rows.filter((item) => !this._matchKey(item, Key, TableName));
      this._save();
      return {};
    });
  }

  /**
   * Simulates DynamoDB TransactWriteCommand:
   * Evaluates all Put, Update, ConditionCheck operations against a cloned snapshot.
   * If any ConditionExpression fails, throws TransactionCanceledException with CancellationReasons
   * and leaves stored state untouched.
   */
  async transactWrite({ TransactItems }) {
    return this._withLock(() => {
      const snapshot = this._clone(this.data);
      const reasons = [];
      let failed = false;

      for (const txItem of TransactItems) {
        try {
          if (txItem.Put) {
            this._applyPut(snapshot, txItem.Put);
            reasons.push({ Code: 'None' });
          } else if (txItem.Update) {
            this._applyUpdate(snapshot, txItem.Update);
            reasons.push({ Code: 'None' });
          } else if (txItem.ConditionCheck) {
            this._applyConditionCheck(snapshot, txItem.ConditionCheck);
            reasons.push({ Code: 'None' });
          } else if (txItem.Delete) {
            const { TableName, Key } = txItem.Delete;
            snapshot[TableName] = (snapshot[TableName] || []).filter(
              (item) => !this._matchKey(item, Key, TableName)
            );
            reasons.push({ Code: 'None' });
          }
        } catch (err) {
          failed = true;
          reasons.push({
            Code: err.name === 'ConditionalCheckFailedException' ? 'ConditionalCheckFailed' : 'TransactionConflict',
            Message: err.message
          });
        }
      }

      if (failed) {
        const txErr = new Error('Transaction cancelled due to conditional check failure');
        txErr.name = 'TransactionCanceledException';
        txErr.CancellationReasons = reasons;
        throw txErr;
      }

      this.data = snapshot;
      this._save();
      return {};
    });
  }

  _applyConditionCheck(snapshot, { TableName, Key, ConditionExpression, ExpressionAttributeNames, ExpressionAttributeValues }) {
    const rows = snapshot[TableName] || [];
    const existing = rows.find((item) => this._matchKey(item, Key, TableName));
    if (!this._evaluateCondition(existing, ConditionExpression, ExpressionAttributeNames, ExpressionAttributeValues)) {
      const err = new Error(`Conditional check failed on ${TableName}`);
      err.name = 'ConditionalCheckFailedException';
      throw err;
    }
  }

  _applyPut(snapshot, { TableName, Item, ConditionExpression, ExpressionAttributeNames, ExpressionAttributeValues }) {
    if (!snapshot[TableName]) snapshot[TableName] = [];
    const keyFields = TABLE_KEYS[TableName] || [];
    const keyObj = {};
    for (const k of keyFields) keyObj[k] = Item[k];

    const existingIdx = snapshot[TableName].findIndex((row) => this._matchKey(row, keyObj, TableName));
    const existing = existingIdx >= 0 ? snapshot[TableName][existingIdx] : undefined;

    if (ConditionExpression) {
      const ok = this._evaluateCondition(existing, ConditionExpression, ExpressionAttributeNames, ExpressionAttributeValues);
      if (!ok) {
        const err = new Error(`Put condition failed on ${TableName}: ${ConditionExpression}`);
        err.name = 'ConditionalCheckFailedException';
        throw err;
      }
    }

    if (existingIdx >= 0) {
      snapshot[TableName][existingIdx] = this._clone(Item);
    } else {
      snapshot[TableName].push(this._clone(Item));
    }
  }

  _applyUpdate(snapshot, {
    TableName,
    Key,
    UpdateExpression,
    ConditionExpression,
    ExpressionAttributeNames = {},
    ExpressionAttributeValues = {}
  }) {
    if (!snapshot[TableName]) snapshot[TableName] = [];
    const idx = snapshot[TableName].findIndex((row) => this._matchKey(row, Key, TableName));
    const existing = idx >= 0 ? snapshot[TableName][idx] : undefined;

    if (ConditionExpression) {
      const ok = this._evaluateCondition(existing, ConditionExpression, ExpressionAttributeNames, ExpressionAttributeValues);
      if (!ok) {
        const err = new Error(`Update condition failed on ${TableName}: ${ConditionExpression}`);
        err.name = 'ConditionalCheckFailedException';
        throw err;
      }
    }

    if (!existing) {
      const err = new Error(`Item not found in ${TableName}`);
      err.name = 'ConditionalCheckFailedException';
      throw err;
    }

    const updated = this._clone(existing);
    this._executeUpdateExpression(updated, UpdateExpression, ExpressionAttributeNames, ExpressionAttributeValues);
    snapshot[TableName][idx] = updated;
    return updated;
  }

  _resolveAttrName(token, names = {}) {
    const trimmed = token.trim();
    return names[trimmed] || trimmed;
  }

  _resolveOperand(item, token, names = {}, values = {}) {
    const t = token.trim();
    if (Object.prototype.hasOwnProperty.call(values, t)) {
      return values[t];
    }
    const attr = this._resolveAttrName(t, names);
    return item ? item[attr] : undefined;
  }

  _evaluateCondition(item, expr, names = {}, values = {}) {
    if (!expr) return true;
    const clauses = expr.split(/\s+AND\s+/i);
    return clauses.every((rawClause) => {
      const clause = rawClause.trim();

      const notExistsMatch = clause.match(/^attribute_not_exists\(([^)]+)\)$/i);
      if (notExistsMatch) {
        const attr = this._resolveAttrName(notExistsMatch[1], names);
        return !item || item[attr] === undefined;
      }

      const existsMatch = clause.match(/^attribute_exists\(([^)]+)\)$/i);
      if (existsMatch) {
        const attr = this._resolveAttrName(existsMatch[1], names);
        return Boolean(item && item[attr] !== undefined);
      }

      const cmpMatch = clause.match(/^(.+?)\s*(>=|<=|<>|=|>|<)\s*(.+)$/);
      if (cmpMatch) {
        const [, lhsRaw, op, rhsRaw] = cmpMatch;
        const lhs = this._resolveOperand(item, lhsRaw, names, values);
        const rhs = this._resolveOperand(item, rhsRaw, names, values);
        if (op === '=') return lhs === rhs;
        if (op === '<>') return lhs !== rhs;
        if (op === '>=') return Number(lhs) >= Number(rhs);
        if (op === '<=') return Number(lhs) <= Number(rhs);
        if (op === '>') return Number(lhs) > Number(rhs);
        if (op === '<') return Number(lhs) < Number(rhs);
      }

      return false;
    });
  }

  _executeUpdateExpression(item, updateExpr, names = {}, values = {}) {
    // Supports SET clauses with arithmetic (+, -) and direct assignment
    const setMatch = updateExpr.match(/SET\s+(.+)$/i);
    if (!setMatch) return;
    const assignments = setMatch[1].split(',');
    for (const assignment of assignments) {
      const eqIdx = assignment.indexOf('=');
      if (eqIdx === -1) continue;
      const lhs = this._resolveAttrName(assignment.slice(0, eqIdx), names);
      const rhs = assignment.slice(eqIdx + 1).trim();

      const addMatch = rhs.match(/^([^\s+-]+)\s*([+-])\s*([^\s+-]+)$/);
      if (addMatch) {
        const leftVal = Number(this._resolveOperand(item, addMatch[1], names, values) ?? 0);
        const op = addMatch[2];
        const rightVal = Number(this._resolveOperand(item, addMatch[3], names, values) ?? 0);
        item[lhs] = op === '+' ? leftVal + rightVal : leftVal - rightVal;
      } else {
        item[lhs] = this._resolveOperand(item, rhs, names, values);
      }
    }
  }
}

export const localStore = new LocalAtomicStore();
