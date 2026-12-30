const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  sequelize.define("snack_orders", {
    order_id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    booking_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'bookings',
        key: 'booking_id'
      }
    },
    // JSON snapshot of [{snack_id, name, price, qty}] at order time
    items: {
      type: DataTypes.TEXT,
    },
    created_at: {
      type: DataTypes.STRING,
    },
  },
  {
    timestamps: false,
  });
};
