import { betterAuth } from 'better-auth';
import { admin } from 'better-auth/plugins';
import { mongodbAdapter } from 'better-auth/adapters/mongodb';
import { authDb, mongoClient } from '../db.js';
import { ac, roles } from './permissions.js';

/**
 * Better Auth instance for MediDrop.
 *
 * All configuration comes from environment variables — never hardcode
 * secrets here. Required `.env` keys:
 *   BETTER_AUTH_SECRET  ≥32 chars, random (e.g. `openssl rand -base64 32`)
 *   BETTER_AUTH_URL     this server's public URL (e.g. http://localhost:5000)
 *   CLIENT_URL          frontend origin   (e.g. http://localhost:3000)
 */
export const auth = betterAuth({
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL,
  // The Next.js client runs on a different origin (port) — allow it to
  // send credentialed (cookie) requests to our auth endpoints.
  trustedOrigins: [process.env.CLIENT_URL].filter(Boolean),
  database: mongodbAdapter(authDb, { client: mongoClient }),
  emailAndPassword: {
    enabled: true,
  },
  // Safety net: every newly created account defaults to role "user".
  // (The admin plugin also installs a default-role hook; `role` is marked
  // `input: false` in the schema, so clients cannot supply it at sign-up.
  // Roles are only ever assigned through admin logic — see middleware/roles.)
  databaseHooks: {
    user: {
      create: {
        before: (user) => ({
          data: { role: user.role ?? 'user' },
        }),
      },
    },
  },
  plugins: [
    admin({
      ac,
      roles,
      defaultRole: 'user',
      adminRoles: ['admin'],
    }),
  ],
});
