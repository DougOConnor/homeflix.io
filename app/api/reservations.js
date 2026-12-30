const express = require('express');
const router = express.Router();

const { models } = require('../models');
const { requireUser, requireAdmin } = require("./utils/auth");
const sequelize = require('../models');
const { Op, Transaction } = require('sequelize');

const sendReservationConfirmation = require('./email/email').sendReservationConfirmation

// Snapshot names/prices at order time from the live menu. Anything no longer
// available is left out.
const buildSnackItems = async (requested, transaction) => {
    if (!Array.isArray(requested) || requested.length === 0) return []
    const snacks = await models.snacks.findAll({ where: { available: true }, transaction })
    const byId = {}
    snacks.forEach(s => { byId[s.snack_id] = s })
    const items = []
    requested.forEach(item => {
        const snack = byId[item.snack_id]
        const qty = parseInt(item.qty)
        if (snack && qty > 0) {
            items.push({ snack_id: snack.snack_id, name: snack.name, price: snack.price, qty: qty })
        }
    })
    return items
}

// Check out: saves the booking, its seats and any snacks together, or not at all
router.post('/', requireUser, async (req, res, next) => {
    try {
        const user_id = req.actingUser.user_id
        const { showing_id, seats, snacks } = req.body
        if (!showing_id || !Array.isArray(seats) || seats.length === 0) {
            return res.status(400).send({ error: 'showing_id and seats are required', status: 'error' })
        }

        // IMMEDIATE takes the write lock up front, so two guests can't both
        // pass the seat check before either one has booked
        const result = await sequelize.transaction({ type: Transaction.TYPES.IMMEDIATE }, async (transaction) => {
            const taken = await models.reservations.count({
                where: { showing_id: showing_id, seat_id: { [Op.in]: seats } },
                transaction
            })
            if (taken > 0) return null

            const now = new Date().toISOString()
            const booking = await models.bookings.create({ user_id, showing_id, created_at: now }, { transaction })
            await models.reservations.bulkCreate(
                seats.map(seat_id => ({ seat_id, showing_id, user_id, booking_id: booking.booking_id })),
                { transaction }
            )
            const items = await buildSnackItems(snacks, transaction)
            if (items.length > 0) {
                await models.snack_orders.create({
                    booking_id: booking.booking_id,
                    items: JSON.stringify(items),
                    created_at: now,
                }, { transaction })
            }
            return { booking_id: booking.booking_id, snacks: items }
        })

        if (!result) {
            return res.send({"error": "Seats already taken", "status": "error"})
        }
        sendReservationConfirmation(showing_id, user_id).catch(err => console.log("confirmation email failed:", err.message))
        res.send({ status: 'success', ...result })
    } catch (err) {
        next(err)
    }

});

// Bookings for the logged-in user, grouped by showing (one entry per ticket)
router.get('/mine', requireUser, async (req, res, next) => {
    try {
        const user_id = req.actingUser.user_id
        const email = req.actingUser.email

        const rows = await sequelize.models.reservations.findAll({
            where: { user_id: user_id },
            include: [sequelize.models.showings]
        })

        const grouped = {}
        rows.forEach(row => {
            const showing = row.showing
            if (!showing) return
            if (!grouped[row.showing_id]) {
                let movieJson = {}
                try {
                    movieJson = JSON.parse(showing.movie_json) || {}
                } catch (e) {}
                grouped[row.showing_id] = {
                    showing_id: row.showing_id,
                    title: showing.title,
                    poster_path: showing.poster_path,
                    backdrop_path: movieJson.backdrop_path || null,
                    showing_datetime: showing.showing_datetime,
                    email: email,
                    seats: [],
                    snacks: []
                }
            }
            grouped[row.showing_id].seats.push(row.seat_id)
        })

        // Attach the snacks from each of the user's bookings
        const orders = await sequelize.models.snack_orders.findAll({
            include: [{ model: models.bookings, where: { user_id: user_id } }]
        })
        orders.forEach(order => {
            const group = grouped[order.booking.showing_id]
            if (!group) return
            let items = []
            try {
                items = JSON.parse(order.items) || []
            } catch (e) {}
            group.snacks = group.snacks.concat(items)
        })

        const tickets = Object.values(grouped)
        tickets.forEach(t => t.seats.sort())
        tickets.sort((a, b) => (a.showing_datetime < b.showing_datetime ? 1 : -1))
        res.send(tickets)
    } catch (err) {
        next(err)
    }
});

// Everyone booked into a showing, with their seats and snacks (admin)
router.get('/showing/:showing_id', requireAdmin, async (req, res, next) => {
    try {
        const showing = await models.showings.findByPk(req.params.showing_id, {
            attributes: ['showing_id', 'title', 'poster_path', 'showing_datetime']
        })
        if (!showing) {
            return res.status(404).send({ error: 'Showing not found' })
        }
        const rows = await models.bookings.findAll({
            where: { showing_id: showing.showing_id },
            include: [
                { model: models.user, attributes: ['email'] },
                models.reservations,
                // Separate query: joining both lists would repeat each seat per order
                { model: models.snack_orders, separate: true },
            ]
        })
        const bookings = rows.map(row => ({
            booking_id: row.booking_id,
            email: row.user ? row.user.email : null,
            created_at: row.created_at,
            seats: row.reservations
                .map(seat => ({ seat_id: seat.seat_id, checked_in: !!seat.checked_in, checked_in_at: seat.checked_in_at }))
                .sort((a, b) => a.seat_id.localeCompare(b.seat_id, undefined, { numeric: true })),
            snacks: row.snack_orders.flatMap(order => {
                try {
                    return JSON.parse(order.items) || []
                } catch (e) {
                    return []
                }
            }),
        }))
        // Seat order, so the list reads like the room
        const firstSeat = booking => booking.seats.length > 0 ? booking.seats[0].seat_id : ''
        bookings.sort((a, b) => firstSeat(a).localeCompare(firstSeat(b), undefined, { numeric: true }))
        res.send({ showing, bookings })
    } catch (err) {
        next(err)
    }
});

// Check-in status for a showing (admin — used by the ticket scanner)
router.get('/check-in/:showing_id', requireAdmin, async (req, res, next) => {
    try {
        const rows = await models.reservations.findAll({
            where: { showing_id: req.params.showing_id },
            include: [sequelize.models.user]
        })
        res.send(rows.map(row => ({
            seat_id: row.seat_id,
            checked_in: row.checked_in === true || row.checked_in === 1,
            checked_in_at: row.checked_in_at,
            email: row.user ? row.user.email : null,
        })))
    } catch (err) {
        next(err)
    }
});

// Mark seats as checked in (admin — used by the ticket scanner)
router.post('/check-in', requireAdmin, async (req, res, next) => {
    try {
        const { showing_id, seats } = req.body
        if (!showing_id || !Array.isArray(seats)) {
            return res.status(400).send({ error: 'showing_id and seats are required' })
        }
        const rows = await models.reservations.findAll({
            where: { showing_id: showing_id, seat_id: { [Op.in]: seats } }
        })
        const found = {}
        rows.forEach(row => { found[row.seat_id] = row })

        const results = {}
        const now = new Date().toISOString()
        for (const seat of seats) {
            const row = found[seat]
            if (!row) {
                results[seat] = { status: 'no_reservation' }
            } else if (row.checked_in) {
                results[seat] = { status: 'already_checked_in', checked_in_at: row.checked_in_at }
            } else {
                await row.update({ checked_in: true, checked_in_at: now })
                results[seat] = { status: 'checked_in', checked_in_at: now }
            }
        }
        res.send({ results })
    } catch (err) {
        next(err)
    }
});

router.get('/', requireAdmin, async (req, res, next) => {
    try {
        let data = await sequelize.models.reservations.findAll({
            include: [
                sequelize.models.showings,
                sequelize.models.user,
            ]
        })
        res.send(data)
    } catch (err) {
        console.log(err)
        next(err)
    }

});

// Cancel a seat. Cancelling a booking's last seat removes the booking and its snacks.
router.delete('/:showing_id/:seat_id', requireUser, async (req, res, next) => {
    try {
      const user = req.actingUser
      const where = { showing_id: req.params.showing_id, seat_id: req.params.seat_id }
      if (!(user.is_admin === true || user.is_admin === 1)) {
        where.user_id = user.user_id
      }
      await sequelize.transaction({ type: Transaction.TYPES.IMMEDIATE }, async (transaction) => {
        const rows = await models.reservations.findAll({ where, transaction })
        await models.reservations.destroy({ where, transaction })
        for (const booking_id of new Set(rows.map(row => row.booking_id))) {
          const seatsLeft = await models.reservations.count({ where: { booking_id }, transaction })
          if (seatsLeft === 0) {
            await models.bookings.destroy({ where: { booking_id }, transaction })
          }
        }
      })
      res.send({"status": "success"})
    } catch (err) {
      next(err)
    }
  });


module.exports = router;
