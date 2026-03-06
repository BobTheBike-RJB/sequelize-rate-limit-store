// A `sequelize` store for the `express-rate-limit` middleware.

const { Sequelize } = require("sequelize");
const createRateLimitModel = require("./rate-limit-model");

/**
 * A `Store` for the `express-rate-limit` package that stores hit counts in
 * a database connection defined by Sequelize.
 */
class SequelizeStore {
  /**
   * The duration of time before which all hit counts are reset (in milliseconds).
   */
  windowMs;

  /**
   * The string to prepend to the key
   */
  prefix;

  /**
   * The Sequelize instance.
   */
  sequelize;

  /**
   * The RateLimit model.
   */
  RateLimit;

  /**
   * @constructor for `SequelizeStore`.
   *
   * @param options {Object} - The options used to configure the store's behaviour.
   * @param options.store {Sequelize|Object} - A Sequelize instance or connection config object.
   * @param options.prefix {string} - Optional prefix for keys (default: 'def').
   * @param options.tableName {string} - Optional table name (default: 'rate_limits').
   */
  constructor(options = {}) {
    this.prefix = options?.prefix ?? "def";
    const tableName = options?.tableName ?? "rate_limits";

    // Initialize Sequelize instance
    if (options?.store instanceof Sequelize) {
      this.sequelize = options.store;
    } else if (options?.store && typeof options.store === "object") {
      this.sequelize = new Sequelize(options.store);
    } else {
      // Default to in-memory SQLite
      this.sequelize = new Sequelize("sqlite::memory:");
    }

    // Create the RateLimit model
    this.RateLimit = createRateLimitModel(this.sequelize, tableName);
  }

  /**
   * The init method - called by express-rate-limit.
   *
   * @param options {RateLimitOptions} - The options used to setup express-rate-limit.
   */
  async init(options) {
    this.windowMs = options.windowMs;
    // Sync the model with the database
    await this.RateLimit.sync();
  }

  /**
   * Method to prefix the keys with the given text.
   *
   * Call this from get, increment, decrement, resetKey, etc.
   *
   * @param key {string} - The key.
   *
   * @returns {string} - The text + the key.
   */
  prefixKey(key) {
    return `${this.prefix}${key}`;
  }

  /**
   * Method to fetch a client's hit count and reset time.
   *
   * @param key {string} - The identifier for a client.
   *
   * @returns {ClientRateLimitInfo | undefined} - The number of hits and reset time for that client.
   *
   * @public
   */
  async get(key) {
    const row = await this.RateLimit.findByPk(this.prefixKey(key));
    if (!row) return undefined;
    return {
      totalHits: row.totalHits,
      resetTime: new Date(row.resetTime),
    };
  }

  /**
   * Method to increment a client's hit counter.
   *
   * @param key {string} - The identifier for a client.
   *
   * @returns {IncrementResponse} - The number of hits and reset time for that client.
   *
   * @public
   */
  async increment(key) {
    // Clear expired entries
    await this.RateLimit.destroy({
      where: {
        resetTime: {
          [Sequelize.Op.lte]: Date.now(),
        },
      },
    });

    const prefixedKey = this.prefixKey(key);
    const row = await this.RateLimit.findByPk(prefixedKey);

    if (row) {
      await row.increment("totalHits");
    } else {
      await this.RateLimit.create({
        key: prefixedKey,
        totalHits: 1,
        resetTime: Date.now() + this.windowMs,
      });
    }

    return this.get(key);
  }

  /**
   * Method to decrement a client's hit counter.
   *
   * @param key {string} - The identifier for a client.
   *
   * @public
   */
  async decrement(key) {
    const row = await this.RateLimit.findByPk(this.prefixKey(key));
    if (row) {
      await row.decrement("totalHits");
    }
  }

  /**
   * Method to reset a client's hit counter.
   *
   * @param key {string} - The identifier for a client.
   *
   * @public
   */
  async resetKey(key) {
    await this.RateLimit.destroy({
      where: { key: this.prefixKey(key) },
    });
  }

  /**
   * Method to reset everyone's hit counter.
   *
   * @public
   */
  async resetAll() {
    await this.RateLimit.destroy({
      where: {},
      truncate: true,
    });
  }

  /**
   * Method to shutdown the store and release all resources.
   */
  async shutdown() {
    // Clear expired entries before closing
    await this.RateLimit.destroy({
      where: {
        resetTime: {
          [Sequelize.Op.lte]: Date.now(),
        },
      },
    });
    // Close the Sequelize connection
    await this.sequelize.close();
  }
}

module.exports = SequelizeStore;
