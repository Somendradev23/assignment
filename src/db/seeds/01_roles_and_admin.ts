import type { Knex } from 'knex';
import bcrypt from 'bcryptjs';

const ROLES = ['CUSTOMER', 'PROVIDER', 'ADMIN'] as const;

export async function seed(knex: Knex): Promise<void> {
  await knex('roles')
    .insert(ROLES.map((name) => ({ name })))
    .onConflict('name')
    .ignore();

  const adminRole = await knex('roles').where({ name: 'ADMIN' }).first();
  if (!adminRole) throw new Error('ADMIN role missing after seed');

  const adminEmail = process.env.SEED_ADMIN_EMAIL ?? 'admin@example.com';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? 'Admin123!';
  const saltRounds = Number(process.env.BCRYPT_SALT_ROUNDS ?? 10);

  const existingAdmin = await knex('users').where({ email: adminEmail }).first();
  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash(adminPassword, saltRounds);
    await knex('users').insert({
      email: adminEmail,
      password_hash: passwordHash,
      name: 'Platform Admin',
      role_id: adminRole.id,
    });
    console.log(`Seeded ADMIN user: ${adminEmail}`);
  }
}
