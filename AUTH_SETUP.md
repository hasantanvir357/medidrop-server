# MediDrop — Authentication & Role-Based Access (Better Auth)

This server uses [Better Auth](https://www.better-auth.com) with MongoDB for
session-based authentication and a **3-tier role system**: `user`,
`moderator`, `admin`.

## Required `.env` keys

| Key | Example | Purpose |
|---|---|---|
| `MONGO_URI` | `mongodb://...` | Shared by Mongoose (app models) and Better Auth (auth collections). |
| `BETTER_AUTH_SECRET` | 32+ random chars | Signs sessions/cookies. Generate: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` |
| `BETTER_AUTH_URL` | `http://localhost:5000` | This server's public base URL (Better Auth base). |
| `CLIENT_URL` | `http://localhost:3000` | Frontend origin — added to CORS + `trustedOrigins` so credentialed cookie requests work. |
| `PORT` | `5000` (optional) | Server port. |

> Never commit real secrets. `.env` is already git-ignored.

Legacy keys (`JWT_SECRET`, `JWT_EXPIRES_IN`) are unused by Better Auth and can
be removed once the old JWT flow is fully retired.

## Server files

| File | Purpose |
|---|---|
| `config/auth.js` | Better Auth instance (MongoDB adapter, email/password, admin plugin, default-role hook). |
| `config/permissions.js` | Access control: `user` / `moderator` / `admin` role definitions. |
| `middleware/auth.js` | `requireAuth` (session → `req.user`/`req.session`) and `requireRole(...roles)` (403 guard). |
| `routes/user.js` | Example protected routes showing middleware usage. |
| `scripts/create-admin.js` | Bootstrap script to create/promote the first admin. |
| `db.js` | Mongoose connection + native `MongoClient` used by Better Auth. |
| `index.js` | CORS → Better Auth handler → JSON parser → routes (order matters). |

### Usage in new routes

```js
import { requireAuth, requireRole } from '../middleware/auth.js';

router.get('/orders', requireAuth, requireRole('user', 'moderator', 'admin'), handler);
router.post('/roles', requireAuth, requireRole('admin'), handler);
```

### Built-in Better Auth endpoints (all under `/api/auth`)

- `POST /api/auth/sign-up/email`, `POST /api/auth/sign-in/email`, `POST /api/auth/sign-out`
- `GET  /api/auth/get-session` — returns `{ session, user }` (incl. `role`)
- Admin (session + permission required):
  `POST /admin/set-role`, `GET /admin/list-users`, `POST /admin/create-user`,
  `POST /admin/ban-user`, `POST /admin/remove-user`, ...

### Create the first admin

```bash
node scripts/create-admin.js admin@medidrop.com "S3curePass!" "Site Admin"
```

## Roles

| Role | Permissions (via access control) |
|---|---|
| `user` | None (default for every new registration). |
| `moderator` | `user: get, list, update, ban` · `session: list, revoke` |
| `admin` | Full default admin statements (incl. `set-role`, `delete`, `impersonate`). |

- New sign-ups always get `role: "user"` — the `role` field is `input: false`
  (clients cannot supply it; attempts return `FIELD_NOT_ALLOWED`), and a
  `databaseHooks` safety net defaults it anyway.
- Roles are only changed by admins (`POST /api/auth/admin/set-role`) or the
  bootstrap script.

---

## Frontend adjustments (`medidrop-client`) — checklist

1. **Install**: `npm install better-auth`
2. **`.env.local`**:
   ```env
   NEXT_PUBLIC_API_URL=http://localhost:5000
   ```
3. **`src/lib/permissions.ts`** — mirror `medidrop-server/permissions.js` (keep in sync).
4. **`src/lib/auth-client.ts`**:
   ```ts
   import { createAuthClient } from 'better-auth/react';
   import { adminClient } from 'better-auth/client/plugins';
   import { ac, roles } from '@/lib/permissions';

   export const authClient = createAuthClient({
     baseURL: process.env.NEXT_PUBLIC_API_URL,
     plugins: [adminClient({ ac, roles })],
   });
   ```
5. **`src/lib/api.ts`** — add `credentials: 'include'` to the `fetch` call so
   session cookies are sent with custom API requests.
6. **Pages/components**:
   - `/login` → `authClient.signIn.email({ email, password })`
   - `/register` → `authClient.signUp.email({ email, password, name })`
   - Logout (Navbar `AuthDropdown`) → `authClient.signOut()`
   - Profile/Dashboard/Navbar → `authClient.useSession()` for
     `data?.user` (includes `role` for role-aware UI)
7. **Cookies/CORS**: dev works as-is — `localhost:3000` → `localhost:5000` is
   *same-site* (SameSite ignores ports) and the server sends
   `Access-Control-Allow-Origin: http://localhost:3000` +
   `Allow-Credentials: true`. For production on different domains, serve both
   behind one domain/a reverse proxy, or configure HTTPS + secure cookies.

## Verification (all passing)

```
GET  /api/auth/ok                      → 200 {"ok":true}
POST /api/auth/sign-up/email           → 200, session cookie, role="user"
POST /api/auth/sign-up/email + role    → 400 FIELD_NOT_ALLOWED
GET  /api/users/me (cookie)            → 200 user
GET  /api/users/me (no cookie)         → 401
GET  /api/users/staff  as user         → 403
GET  /api/users/admin as user          → 403
GET  /api/users/staff  as moderator    → 200
GET  /api/users/admin as moderator     → 403
GET  /api/users/admin as admin         → 200
POST /api/auth/admin/set-role          → 200 (admin promotes user→moderator)
POST /api/auth/sign-out                → 200, session invalidated (401 after)
OPTIONS preflight from :3000           → 204 + allow-credentials headers
```
