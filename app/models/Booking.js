const { DataTypes } = require('sequelize');

// One checkout by one user for one showing. Owns its seats (reservations) and
// snack orders; deleting a booking removes both.
module.exports = (sequelize) => {
  sequelize.define("bookings", {
    booking_id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    user_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'users',
        key: 'user_id'
      }
    },
    showing_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'showings',
        key: 'showing_id'
      }
    },
    // NULL for bookings that predate this table
    created_at: {
      type: DataTypes.STRING,
      allowNull: true,
    },
  },
  {
    timestamps: false,
  });
};
