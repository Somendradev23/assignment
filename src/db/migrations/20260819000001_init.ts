import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('roles', (t) => {
    t.increments('id').primary();
    t.string('name', 32).notNullable().unique();
  });

  await knex.schema.createTable('users', (t) => {
    t.increments('id').primary();
    t.string('email', 255).notNullable().unique();
    t.string('password_hash', 255).notNullable();
    t.string('name', 120).notNullable();
    t.integer('role_id').unsigned().notNullable().references('id').inTable('roles').onDelete('RESTRICT');
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    t.index(['role_id'], 'idx_users_role');
  });

  await knex.schema.createTable('service_areas', (t) => {
    t.increments('id').primary();
    t.string('name', 120).notNullable().unique();
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
  });

  await knex.schema.createTable('provider_service_areas', (t) => {
    t.increments('id').primary();
    t.integer('provider_id').unsigned().notNullable().references('id').inTable('users').onDelete('CASCADE');
    t.integer('service_area_id').unsigned().notNullable().references('id').inTable('service_areas').onDelete('CASCADE');
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    t.unique(['provider_id', 'service_area_id'], { indexName: 'uq_provider_area' });
    t.index(['service_area_id'], 'idx_psa_area');
  });

  await knex.schema.createTable('bookings', (t) => {
    t.increments('id').primary();
    t.integer('customer_id').unsigned().notNullable().references('id').inTable('users').onDelete('RESTRICT');
    t.integer('provider_id').unsigned().nullable().references('id').inTable('users').onDelete('RESTRICT');
    t.integer('service_area_id').unsigned().notNullable().references('id').inTable('service_areas').onDelete('RESTRICT');
    t.string('service_type', 120).notNullable();
    t.dateTime('scheduled_at').notNullable();
    t.text('address').notNullable();
    t.enu('status', ['PENDING', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'], {
      useNative: false,
      enumName: 'booking_status',
    })
      .notNullable()
      .defaultTo('PENDING');
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    t.timestamp('accepted_at').nullable();
    t.timestamp('updated_at').notNullable().defaultTo(knex.fn.now());

    // A provider queries "available bookings in my areas" -> (service_area_id, status).
    t.index(['service_area_id', 'status'], 'idx_bookings_area_status');
    // A customer lists their own bookings -> (customer_id).
    t.index(['customer_id'], 'idx_bookings_customer');
    // A provider lists bookings assigned to them -> (provider_id).
    t.index(['provider_id'], 'idx_bookings_provider');
  });

  await knex.schema.createTable('idempotency_keys', (t) => {
    t.increments('id').primary();
    t.integer('customer_id').unsigned().notNullable().references('id').inTable('users').onDelete('CASCADE');
    t.string('idempotency_key', 255).notNullable();
    t.string('request_hash', 64).notNullable(); // sha256 hex of the canonical payload
    t.integer('booking_id').unsigned().nullable().references('id').inTable('bookings').onDelete('SET NULL');
    t.integer('response_status').notNullable();
    t.json('response_body').notNullable();
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    // One key per customer; also lets a different customer reuse the same string.
    t.unique(['customer_id', 'idempotency_key'], { indexName: 'uq_idem_customer_key' });
  });

  await knex.schema.createTable('notification_outbox', (t) => {
    t.increments('id').primary();
    t.integer('booking_id').unsigned().notNullable().references('id').inTable('bookings').onDelete('CASCADE');
    t.integer('provider_id').unsigned().notNullable().references('id').inTable('users').onDelete('CASCADE');
    t.enu('status', ['PENDING', 'ENQUEUED'], { useNative: false, enumName: 'outbox_status' })
      .notNullable()
      .defaultTo('PENDING');
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    t.timestamp('enqueued_at').nullable();
    // Prevents duplicate outbox rows (hence duplicate jobs) per booking/provider.
    t.unique(['booking_id', 'provider_id'], { indexName: 'uq_outbox_booking_provider' });
    t.index(['status'], 'idx_outbox_status');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('notification_outbox');
  await knex.schema.dropTableIfExists('idempotency_keys');
  await knex.schema.dropTableIfExists('bookings');
  await knex.schema.dropTableIfExists('provider_service_areas');
  await knex.schema.dropTableIfExists('service_areas');
  await knex.schema.dropTableIfExists('users');
  await knex.schema.dropTableIfExists('roles');
}
