import 'dotenv/config';
import connectDB, { mongoClient } from '../db.js';
import { auth } from '../config/auth.js';

/**
 * Creates (or promotes) an admin account — first-admin bootstrap script.
 *
 * Usage:
 *   node scripts/create-admin.js <email> <password> [name]
 *
 * Example:
 *   node scripts/create-admin.js admin@medidrop.com "S3curePass!" "Site Admin"
 *
 * Notes:
 *  - `auth.api.createUser` is called server-side without request headers,
 *    which Better Auth allows for trusted bootstrap calls (no session needed).
 *  - `auth.api.setRole`/`listUsers` require an authenticated admin session,
 *    so the promote path reads/writes MongoDB directly instead.
 */
const [email, password, name = 'Admin'] = process.argv.slice(2);

if (!email || !password) {
  console.error('Usage: node scripts/create-admin.js <email> <password> [name]');
  process.exit(1);
}

await connectDB();

try {
  const existingUser = await mongoClient
    .db()
    .collection('user')
    .findOne({ email: email.toLowerCase() });

  if (existingUser) {
    // Promote the existing account to admin (direct DB write — bootstrap only).
    await mongoClient
      .db()
      .collection('user')
      .updateOne({ email: email.toLowerCase() }, { $set: { role: 'admin' } });
    console.log(`Promoted existing user ${email} to admin.`);
  } else {
    const newUser = await auth.api.createUser({
      body: { email, password, name, role: 'admin' },
    });
    console.log(
      `Created admin user ${email} (id: ${newUser.user?.id ?? newUser.id ?? 'n/a'})`
    );
  }
  process.exit(0);
} catch (error) {
  console.error('Failed to create admin:', error.message);
  process.exit(1);
}
