import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { useNavigate, useParams } from 'react-router-dom';
import { Button, Card, CardBody, Chip, Spinner } from '@heroui/react';
import { Icon } from '@iconify/react';

import { formatDate, formatTime } from '../../utils/datetime';

// Adds up quantities so the same snack ordered twice is one line
const combineSnacks = (items) => {
    const byKey = {};
    items.forEach(item => {
        const key = item.snack_id + '|' + item.name;
        if (!byKey[key]) byKey[key] = { key: key, name: item.name, qty: 0 };
        byKey[key].qty += item.qty;
    });
    return Object.values(byKey).sort((a, b) => a.name.localeCompare(b.name));
}

const formatBookedAt = (value) => {
    if (!value) return 'Booking time not recorded';
    const date = new Date(value).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
    return 'Booked ' + date + ' at ' + formatTime(value);
}

const Label = ({ children }) => (
    <p className='text-[10px] uppercase tracking-[0.2em] text-foreground/50 mb-2'>{children}</p>
);

const Stat = ({ label, value }) => (
    <div className='flex-1 min-w-0 px-3 sm:px-5 py-4'>
        <p className='font-marquee text-3xl text-foreground leading-none'>{value}</p>
        <p className='text-xs text-foreground/50 mt-1.5'>{label}</p>
    </div>
);

const BookingCard = ({ booking }) => {
    const snacks = combineSnacks(booking.snacks);
    const arrived = booking.seats.filter(seat => seat.checked_in).length;
    const allArrived = arrived === booking.seats.length;

    return (
        <Card as='li' className='bg-content1/80 border border-white/10'>
            <CardBody className='p-4 md:p-5'>
                <div className='flex items-start justify-between gap-3'>
                    <div className='min-w-0'>
                        <p className='font-semibold text-foreground break-words'>{booking.email || 'Unknown guest'}</p>
                        <p className='text-xs text-foreground/50 mt-0.5'>{formatBookedAt(booking.created_at)}</p>
                    </div>
                    {
                        arrived > 0 ?
                        <Chip size='sm' variant='flat' color={allArrived ? 'success' : 'warning'} className='font-semibold flex-shrink-0'>
                            {allArrived ? 'Checked in' : arrived + ' of ' + booking.seats.length + ' checked in'}
                        </Chip>
                        : null
                    }
                </div>
                <div className='grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4'>
                    <div>
                        <Label>Seats</Label>
                        <div className='flex flex-wrap gap-1.5'>
                            {
                                booking.seats.map(seat => (
                                    <Chip
                                        key={seat.seat_id}
                                        size='sm'
                                        variant='flat'
                                        color={seat.checked_in ? 'success' : 'default'}
                                        className='font-semibold'
                                        startContent={seat.checked_in ? <Icon icon="solar:check-circle-bold" height={14} aria-label='Checked in' /> : null}
                                    >
                                        {seat.seat_id}
                                    </Chip>
                                ))
                            }
                        </div>
                    </div>
                    <div>
                        <Label>Snacks</Label>
                        {
                            snacks.length > 0 ?
                            <ul className='text-sm text-foreground space-y-1'>
                                {snacks.map(item => (
                                    <li key={item.key}><span className='font-semibold'>{item.qty} ×</span> {item.name}</li>
                                ))}
                            </ul>
                            : <p className='text-sm text-foreground/50'>None</p>
                        }
                    </div>
                </div>
            </CardBody>
        </Card>
    );
}

const ShowingBookingsScreen = () => {
    const params = useParams();
    const navigate = useNavigate();
    const [data, setData] = useState(null);
    const [error, setError] = useState(null);

    useEffect(() => {
        setData(null);
        setError(null);
        axios.get('/api/v1/reservation/showing/' + params.id).then(response => {
            setData(response.data);
        }).catch(err => {
            const status = err.response && err.response.status;
            if (status === 401) {
                navigate('/login?redirect=' + encodeURIComponent('/admin/showings/' + params.id + '/bookings'), { replace: true });
            } else if (status === 403) {
                setError('Only admins can see bookings.');
            } else if (status === 404) {
                setError('This showing no longer exists.');
            } else {
                setError('Could not load the bookings. Refresh the page to try again.');
            }
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [params.id]);

    const bookings = data ? data.bookings : [];
    const seats = bookings.flatMap(booking => booking.seats);
    const snackTotals = combineSnacks(bookings.flatMap(booking => booking.snacks));

    return (
        <div className='w-full min-h-screen bg-spotlight flex justify-center'>
            <div className='w-full max-w-4xl px-4 md:px-8 pt-6 md:pt-10 pb-10 md:pb-16'>
                <Button
                    size='sm'
                    variant='light'
                    className='text-foreground/60 -ml-3 mb-4'
                    startContent={<Icon icon="solar:alt-arrow-left-linear" height={16} />}
                    onClick={() => navigate('/admin/showings')}
                >
                    Showings
                </Button>

                {
                    error ?
                    <div className='border border-dashed border-white/15 rounded-large p-12 text-center'>
                        <p className='text-foreground/60'>{error}</p>
                    </div>
                    : null
                }
                {
                    !data && !error ?
                    <div className='flex justify-center py-20'><Spinner color='primary' aria-label='Loading bookings' /></div>
                    : null
                }

                {
                    data ?
                    <>
                        <div className='flex gap-4 md:gap-5 items-center mb-6'>
                            <img
                                src={data.showing.poster_path ? 'https://image.tmdb.org/t/p/w185/' + data.showing.poster_path : '/tmdb/blank-poster.png'}
                                alt=''
                                className='w-16 md:w-20 rounded-medium object-cover ring-1 ring-white/10 flex-shrink-0'
                            />
                            <div className='min-w-0'>
                                <h1 className='font-marquee text-4xl text-foreground tracking-wider leading-none'>{data.showing.title}</h1>
                                <p className='text-foreground/60 text-sm mt-2'>
                                    {formatDate(data.showing.showing_datetime)} · {formatTime(data.showing.showing_datetime)}
                                </p>
                            </div>
                        </div>

                        {
                            bookings.length === 0 ?
                            <div className='border border-dashed border-white/15 rounded-large p-12 text-center'>
                                <Icon icon="solar:ticket-linear" height={48} className='text-foreground/15 mb-3 inline-block' />
                                <p className='text-foreground/50'>No bookings for this showing yet.</p>
                            </div>
                            :
                            <>
                                <div className='flex divide-x divide-white/10 bg-content1/80 border border-white/10 rounded-large mb-8'>
                                    <Stat label={bookings.length === 1 ? 'Booking' : 'Bookings'} value={bookings.length} />
                                    <Stat label='Seats booked' value={seats.length} />
                                    <Stat label='Checked in' value={seats.filter(seat => seat.checked_in).length} />
                                </div>

                                {
                                    snackTotals.length > 0 ?
                                    <section className='mb-8'>
                                        <h2 className='text-sm font-semibold uppercase tracking-widest text-foreground/50 mb-3'>Snacks to prepare</h2>
                                        <ul className='flex flex-wrap gap-2'>
                                            {snackTotals.map(item => (
                                                <li key={item.key} className='bg-secondary/10 border border-secondary/20 rounded-medium px-3 py-2 text-sm text-foreground'>
                                                    <span className='font-semibold text-secondary'>{item.qty} ×</span> {item.name}
                                                </li>
                                            ))}
                                        </ul>
                                    </section>
                                    : null
                                }

                                <h2 className='text-sm font-semibold uppercase tracking-widest text-foreground/50 mb-3'>Bookings</h2>
                                <ul className='flex flex-col gap-3'>
                                    {bookings.map(booking => <BookingCard key={booking.booking_id} booking={booking} />)}
                                </ul>
                            </>
                        }
                    </>
                    : null
                }
            </div>
        </div>
    )
}

export default ShowingBookingsScreen;
