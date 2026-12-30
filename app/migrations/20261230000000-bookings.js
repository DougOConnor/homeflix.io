'use strict';

// Introduces bookings: one row per checkout, owning its seats (reservations)
// and its snack orders.
//
// Existing seats have no record of which checkout they came from, so they are
// grouped into one booking per user per showing. created_at is left NULL on
// those because the original booking time was never stored.
//
// Snack orders whose seats were all cancelled have no booking to belong to.
// They are moved to snack_orders_unmatched (only created if needed), not deleted.

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up (queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const run = (sql) => queryInterface.sequelize.query(sql, { transaction });
      const count = async (sql) => {
        const [rows] = await run(sql);
        return rows[0].n;
      };

      const seatsBefore = await count('SELECT COUNT(*) AS n FROM reservations');
      const ordersBefore = await count('SELECT COUNT(*) AS n FROM snack_orders');

      await run(`CREATE TABLE bookings (
        booking_id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL REFERENCES users (user_id),
        showing_id INTEGER NOT NULL REFERENCES showings (showing_id),
        created_at VARCHAR(255)
      )`);
      await run(`INSERT INTO bookings (user_id, showing_id)
        SELECT DISTINCT user_id, showing_id FROM reservations
        ORDER BY showing_id, user_id`);

      // SQLite can't add a NOT NULL foreign key in place, so rebuild the tables
      await run(`CREATE TABLE reservations_new (
        seat_id VARCHAR(255) NOT NULL REFERENCES seats (seat_id),
        showing_id INTEGER NOT NULL REFERENCES showings (showing_id),
        user_id INTEGER NOT NULL REFERENCES users (user_id),
        booking_id INTEGER NOT NULL REFERENCES bookings (booking_id) ON DELETE CASCADE,
        checked_in TINYINT(1) NOT NULL DEFAULT 0,
        checked_in_at VARCHAR(255),
        PRIMARY KEY (seat_id, showing_id, user_id)
      )`);
      await run(`INSERT INTO reservations_new (seat_id, showing_id, user_id, booking_id, checked_in, checked_in_at)
        SELECT r.seat_id, r.showing_id, r.user_id, b.booking_id, r.checked_in, r.checked_in_at
        FROM reservations r
        JOIN bookings b ON b.user_id = r.user_id AND b.showing_id = r.showing_id`);

      await run(`CREATE TABLE snack_orders_new (
        order_id INTEGER PRIMARY KEY AUTOINCREMENT,
        booking_id INTEGER NOT NULL REFERENCES bookings (booking_id) ON DELETE CASCADE,
        items TEXT,
        created_at VARCHAR(255)
      )`);
      await run(`INSERT INTO snack_orders_new (order_id, booking_id, items, created_at)
        SELECT o.order_id, b.booking_id, o.items, o.created_at
        FROM snack_orders o
        JOIN bookings b ON b.user_id = o.user_id AND b.showing_id = o.showing_id`);

      const unmatched = `FROM snack_orders WHERE order_id NOT IN (SELECT order_id FROM snack_orders_new)`;
      const unmatchedCount = await count(`SELECT COUNT(*) AS n ${unmatched}`);
      if (unmatchedCount > 0) {
        await run(`CREATE TABLE snack_orders_unmatched AS SELECT * ${unmatched}`);
        console.log(`${unmatchedCount} snack order(s) had no remaining seats; kept in snack_orders_unmatched`);
      }

      // Throwing rolls everything back and leaves the old tables untouched
      const seatsAfter = await count('SELECT COUNT(*) AS n FROM reservations_new');
      const ordersAfter = await count('SELECT COUNT(*) AS n FROM snack_orders_new');
      if (seatsAfter !== seatsBefore || ordersAfter + unmatchedCount !== ordersBefore) {
        throw new Error(`Bookings backfill mismatch: seats ${seatsBefore} -> ${seatsAfter}, ` +
          `snack orders ${ordersBefore} -> ${ordersAfter} + ${unmatchedCount} unmatched`);
      }

      await run('DROP TABLE reservations');
      await run('ALTER TABLE reservations_new RENAME TO reservations');
      await run('DROP TABLE snack_orders');
      await run('ALTER TABLE snack_orders_new RENAME TO snack_orders');
      await run('CREATE INDEX reservations_booking_id ON reservations (booking_id)');
      await run('CREATE INDEX snack_orders_booking_id ON snack_orders (booking_id)');
    });
  },

  async down (queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const run = (sql) => queryInterface.sequelize.query(sql, { transaction });

      await run(`CREATE TABLE snack_orders_old (
        order_id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        showing_id INTEGER,
        items TEXT,
        created_at VARCHAR(255)
      )`);
      await run(`INSERT INTO snack_orders_old (order_id, user_id, showing_id, items, created_at)
        SELECT o.order_id, b.user_id, b.showing_id, o.items, o.created_at
        FROM snack_orders o
        JOIN bookings b ON b.booking_id = o.booking_id`);
      const [kept] = await run(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'snack_orders_unmatched'`);
      if (kept.length > 0) {
        // New ids: the originals may have been reused since the migration ran
        await run(`INSERT INTO snack_orders_old (user_id, showing_id, items, created_at)
          SELECT user_id, showing_id, items, created_at FROM snack_orders_unmatched`);
        await run('DROP TABLE snack_orders_unmatched');
      }

      await run(`CREATE TABLE reservations_old (
        seat_id VARCHAR(255) NOT NULL REFERENCES seats (seat_id),
        showing_id INTEGER NOT NULL REFERENCES showings (showing_id),
        user_id INTEGER NOT NULL REFERENCES users (user_id),
        checked_in TINYINT(1) NOT NULL DEFAULT 0,
        checked_in_at VARCHAR(255),
        PRIMARY KEY (seat_id, showing_id, user_id)
      )`);
      await run(`INSERT INTO reservations_old (seat_id, showing_id, user_id, checked_in, checked_in_at)
        SELECT seat_id, showing_id, user_id, checked_in, checked_in_at FROM reservations`);

      await run('DROP TABLE snack_orders');
      await run('ALTER TABLE snack_orders_old RENAME TO snack_orders');
      await run('DROP TABLE reservations');
      await run('ALTER TABLE reservations_old RENAME TO reservations');
      await run('DROP TABLE bookings');
    });
  }
};
