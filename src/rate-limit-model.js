const { DataTypes } = require("sequelize");

/**
 * Creates and returns a RateLimit model for Sequelize.
 *
 * @param {Sequelize} sequelize - The Sequelize instance.
 * @param {string} tableName - The name of the table (default: 'rate_limits').
 * @returns {Model} - The RateLimit model.
 */
function createRateLimitModel(sequelize, tableName = "rate_limits") {
  return sequelize.define(
    "RateLimit",
    {
      key: {
        type: DataTypes.STRING,
        primaryKey: true,
        allowNull: false,
      },
      totalHits: {
        type: DataTypes.INTEGER,
        defaultValue: 0,
        allowNull: false,
      },
      resetTime: {
        type: DataTypes.BIGINT,
        allowNull: false,
      },
    },
    {
      tableName,
      timestamps: false,
    },
  );
}

module.exports = createRateLimitModel;
