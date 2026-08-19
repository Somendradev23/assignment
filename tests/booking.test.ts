import { randomUUID } from 'crypto';
import {
  app,
  request,
  db,
  resetDb,
  ensureAdmin,
  registerUser,
  loginAdmin,
} from './helpers';
import { notificationQueue } from '../src/queues/notification.queue';

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

let adminToken: string;
let areaId: number;

async function createArea(name: string): Promise<number> {
  const res = await request(app)
    .post('/api/service-areas')
    .set(bearer(adminToken))
    .send({ name });
  expect(res.status).toBe(201);
  return res.body.serviceArea.id as number;
}

async function assign(providerId: number, area: number): Promise<void> {
  const res = await request(app)
    .post(`/api/service-areas/${area}/providers`)
    .set(bearer(adminToken))
    .send({ providerId });
  expect(res.status).toBe(200);
}

const bookingPayload = (overrides: Record<string, unknown> = {}) => ({
  serviceType: 'Plumbing',
  serviceAreaId: areaId,
  scheduledAt: new Date(Date.now() + 86_400_000).toISOString(),
  address: '123 Test Street',
  ...overrides,
});

beforeAll(async () => {
  await resetDb();
  await ensureAdmin();
  adminToken = await loginAdmin();
  areaId = await createArea(`Downtown-${randomUUID().slice(0, 8)}`);
});

afterAll(async () => {
  await notificationQueue.close();
  await db.destroy();
});

describe('Auth & roles', () => {
  it('rejects requests without a token', async () => {
    const res = await request(app).get('/api/bookings');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('cannot self-register as ADMIN', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'x@x.com', password: 'Password123!', name: 'X', role: 'ADMIN' });
    expect(res.status).toBe(400);
  });

  it('forbids a customer from creating service areas', async () => {
    const customer = await registerUser('CUSTOMER', `c-${randomUUID()}@t.com`);
    const res = await request(app)
      .post('/api/service-areas')
      .set(bearer(customer.token))
      .send({ name: 'Nope' });
    expect(res.status).toBe(403);
  });
});

describe('Booking creation & idempotency', () => {
  it('creates a booking and enforces the idempotency key', async () => {
    const customer = await registerUser('CUSTOMER', `c-${randomUUID()}@t.com`);
    const key = randomUUID();
    const payload = bookingPayload();

    const first = await request(app)
      .post('/api/bookings')
      .set(bearer(customer.token))
      .set('Idempotency-Key', key)
      .send(payload);
    expect(first.status).toBe(201);
    expect(first.body.booking.status).toBe('PENDING');
    const bookingId = first.body.booking.id;

    const replay = await request(app)
      .post('/api/bookings')
      .set(bearer(customer.token))
      .set('Idempotency-Key', key)
      .send(payload);
    expect(replay.status).toBe(201);
    expect(replay.body.booking.id).toBe(bookingId);
    expect(replay.headers['idempotent-replayed']).toBe('true');

    const count = await db('bookings').where({ customer_id: customer.user.id }).count({ c: '*' }).first();
    expect(Number(count?.c)).toBe(1);

    const conflict = await request(app)
      .post('/api/bookings')
      .set(bearer(customer.token))
      .set('Idempotency-Key', key)
      .send({ ...payload, serviceType: 'Electrical' });
    expect(conflict.status).toBe(409);
  });

  it('requires the Idempotency-Key header', async () => {
    const customer = await registerUser('CUSTOMER', `c-${randomUUID()}@t.com`);
    const res = await request(app)
      .post('/api/bookings')
      .set(bearer(customer.token))
      .send(bookingPayload());
    expect(res.status).toBe(400);
  });

  it("one customer's key does not return another customer's booking", async () => {
    const key = 'shared-key';
    const c1 = await registerUser('CUSTOMER', `c-${randomUUID()}@t.com`);
    const c2 = await registerUser('CUSTOMER', `c-${randomUUID()}@t.com`);

    const r1 = await request(app)
      .post('/api/bookings')
      .set(bearer(c1.token))
      .set('Idempotency-Key', key)
      .send(bookingPayload());
    const r2 = await request(app)
      .post('/api/bookings')
      .set(bearer(c2.token))
      .set('Idempotency-Key', key)
      .send(bookingPayload());

    expect(r1.status).toBe(201);
    expect(r2.status).toBe(201);
    expect(r1.body.booking.id).not.toBe(r2.body.booking.id);
    expect(r1.body.booking.customerId).toBe(c1.user.id);
    expect(r2.body.booking.customerId).toBe(c2.user.id);
  });

  it('rejects invalid input and unknown service areas', async () => {
    const customer = await registerUser('CUSTOMER', `c-${randomUUID()}@t.com`);
    const badInput = await request(app)
      .post('/api/bookings')
      .set(bearer(customer.token))
      .set('Idempotency-Key', randomUUID())
      .send({ serviceType: '', serviceAreaId: areaId, scheduledAt: 'not-a-date', address: '' });
    expect(badInput.status).toBe(400);

    const badArea = await request(app)
      .post('/api/bookings')
      .set(bearer(customer.token))
      .set('Idempotency-Key', randomUUID())
      .send(bookingPayload({ serviceAreaId: 999999 }));
    expect(badArea.status).toBe(400);
  });
});

describe('Customer booking visibility', () => {
  it('a customer cannot view another customer booking', async () => {
    const c1 = await registerUser('CUSTOMER', `c-${randomUUID()}@t.com`);
    const c2 = await registerUser('CUSTOMER', `c-${randomUUID()}@t.com`);
    const created = await request(app)
      .post('/api/bookings')
      .set(bearer(c1.token))
      .set('Idempotency-Key', randomUUID())
      .send(bookingPayload());

    const res = await request(app)
      .get(`/api/bookings/${created.body.booking.id}`)
      .set(bearer(c2.token));
    expect(res.status).toBe(403);
  });
});

describe('Provider concurrency on accept', () => {
  it('lets exactly one provider accept a PENDING booking', async () => {
    const customer = await registerUser('CUSTOMER', `c-${randomUUID()}@t.com`);
    const p1 = await registerUser('PROVIDER', `p-${randomUUID()}@t.com`);
    const p2 = await registerUser('PROVIDER', `p-${randomUUID()}@t.com`);
    await assign(p1.user.id, areaId);
    await assign(p2.user.id, areaId);

    const created = await request(app)
      .post('/api/bookings')
      .set(bearer(customer.token))
      .set('Idempotency-Key', randomUUID())
      .send(bookingPayload());
    const bookingId = created.body.booking.id;

    const [a, b] = await Promise.all([
      request(app).post(`/api/bookings/${bookingId}/accept`).set(bearer(p1.token)),
      request(app).post(`/api/bookings/${bookingId}/accept`).set(bearer(p2.token)),
    ]);

    const statuses = [a.status, b.status].sort();
    expect(statuses).toEqual([200, 409]);
    const winner = a.status === 200 ? a : b;
    expect(winner.body.booking.status).toBe('ACCEPTED');
    expect([p1.user.id, p2.user.id]).toContain(winner.body.booking.providerId);
  });

  it('forbids a provider outside the area from accepting', async () => {
    const customer = await registerUser('CUSTOMER', `c-${randomUUID()}@t.com`);
    const outsider = await registerUser('PROVIDER', `p-${randomUUID()}@t.com`);

    const created = await request(app)
      .post('/api/bookings')
      .set(bearer(customer.token))
      .set('Idempotency-Key', randomUUID())
      .send(bookingPayload());

    const res = await request(app)
      .post(`/api/bookings/${created.body.booking.id}/accept`)
      .set(bearer(outsider.token));
    expect(res.status).toBe(403);
  });
});

describe('Status transitions & authorization', () => {
  it('runs the full lifecycle and rejects invalid transitions', async () => {
    const customer = await registerUser('CUSTOMER', `c-${randomUUID()}@t.com`);
    const provider = await registerUser('PROVIDER', `p-${randomUUID()}@t.com`);
    const other = await registerUser('PROVIDER', `p-${randomUUID()}@t.com`);
    await assign(provider.user.id, areaId);
    await assign(other.user.id, areaId);

    const created = await request(app)
      .post('/api/bookings')
      .set(bearer(customer.token))
      .set('Idempotency-Key', randomUUID())
      .send(bookingPayload());
    const id = created.body.booking.id;

    const earlyStart = await request(app)
      .post(`/api/bookings/${id}/start`)
      .set(bearer(provider.token));
    expect(earlyStart.status).toBe(409);

    await request(app).post(`/api/bookings/${id}/accept`).set(bearer(provider.token)).expect(200);

    const wrongStart = await request(app)
      .post(`/api/bookings/${id}/start`)
      .set(bearer(other.token));
    expect(wrongStart.status).toBe(403);

    await request(app).post(`/api/bookings/${id}/start`).set(bearer(provider.token)).expect(200);
    await request(app).post(`/api/bookings/${id}/complete`).set(bearer(provider.token)).expect(200);

    const reAccept = await request(app)
      .post(`/api/bookings/${id}/accept`)
      .set(bearer(other.token));
    expect(reAccept.status).toBe(409);
  });

  it('lets a customer cancel their own PENDING booking but not an accepted one', async () => {
    const customer = await registerUser('CUSTOMER', `c-${randomUUID()}@t.com`);
    const provider = await registerUser('PROVIDER', `p-${randomUUID()}@t.com`);
    await assign(provider.user.id, areaId);

    const created = await request(app)
      .post('/api/bookings')
      .set(bearer(customer.token))
      .set('Idempotency-Key', randomUUID())
      .send(bookingPayload());
    const id = created.body.booking.id;

    await request(app).post(`/api/bookings/${id}/cancel`).set(bearer(customer.token)).expect(200);

    const accept = await request(app)
      .post(`/api/bookings/${id}/accept`)
      .set(bearer(provider.token));
    expect(accept.status).toBe(409);
  });
});

describe('Provider available listing & outbox', () => {
  it('shows available bookings only in assigned areas and records outbox rows', async () => {
    const customer = await registerUser('CUSTOMER', `c-${randomUUID()}@t.com`);
    const provider = await registerUser('PROVIDER', `p-${randomUUID()}@t.com`);
    const otherAreaId = await createArea(`Uptown-${randomUUID().slice(0, 8)}`);
    await assign(provider.user.id, areaId);

    const inArea = await request(app)
      .post('/api/bookings')
      .set(bearer(customer.token))
      .set('Idempotency-Key', randomUUID())
      .send(bookingPayload());

    await request(app)
      .post('/api/bookings')
      .set(bearer(customer.token))
      .set('Idempotency-Key', randomUUID())
      .send(bookingPayload({ serviceAreaId: otherAreaId }));

    const available = await request(app)
      .get('/api/bookings/available')
      .set(bearer(provider.token));
    expect(available.status).toBe(200);
    const ids = available.body.bookings.map((b: { id: number }) => b.id);
    expect(ids).toContain(inArea.body.booking.id);
    for (const b of available.body.bookings) {
      expect(b.serviceAreaId).toBe(areaId);
    }
    const outbox = await db('notification_outbox')
      .where({ booking_id: inArea.body.booking.id, provider_id: provider.user.id })
      .first();
    expect(outbox).toBeTruthy();
  });
});
