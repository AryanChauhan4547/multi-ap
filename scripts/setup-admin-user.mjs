import { Pool } from 'pg';
import bcrypt from 'bcrypt';
import { randomUUID } from 'node:crypto';

async function setupAdmin() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error('DATABASE_URL is not set');
    process.exit(1);
  }

  const pool = new Pool({ connectionString });
  const email = 'ask@gmail.com';
  const password = 'admin123';
  const saltRounds = 10;
  const passwordHash = await bcrypt.hash(password, saltRounds);

  try {
    const res = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
    let userId;

    if (res.rows.length > 0) {
      userId = res.rows[0].id;
      console.log(`Updating existing user ${email} (ID: ${userId})`);
      await pool.query(`
        UPDATE users
        SET role = 'SUPER_ADMIN',
            password_hash = $1,
            email_verified = NOW(),
            is_active = true
        WHERE id = $2
      `, [passwordHash, userId]);
    } else {
      userId = randomUUID();
      console.log(`Creating new user ${email}`);
      const insertRes = await pool.query(`
        INSERT INTO users (id, email, password_hash, role, email_verified, is_active, updated_at, billing_exempt)
        VALUES ($1, $2, $3, 'SUPER_ADMIN', NOW(), true, NOW(), true)
        RETURNING id
      `, [userId, email, passwordHash]);
    }

    console.log(`Successfully set up admin user ${email} with ID ${userId}`);
  } catch (err) {
    console.error('Error setting up admin user:', err);
  } finally {
    await pool.end();
  }
}

setupAdmin();
