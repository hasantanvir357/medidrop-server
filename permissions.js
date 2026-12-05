import { createAccessControl } from 'better-auth/plugins/access';
import {
  defaultStatements,
  adminAc,
} from 'better-auth/plugins/admin/access';

/**
 * Access control for the MediDrop 3-tier role system.
 *
 * Roles:
 *  - user      → regular customers (no admin powers)
 *  - moderator → staff who can review users and moderate sessions
 *  - admin     → full control (role management, deletes, bans, ...)
 *
 * NOTE: This file must be mirrored in `medidrop-client/src/lib/permissions.ts`
 * (the frontend needs the same `ac`/`roles` for `adminClient({...})`).
 * Keep both copies in sync.
 */

// Reuse Better Auth's default admin statements (user + session resources)
// so the built-in admin endpoints keep working unchanged.
export const ac = createAccessControl(defaultStatements);

/** Regular customer: no user/session management permissions. */
export const user = ac.newRole({
  user: [],
  session: [],
});

/** Moderator: read/update users, ban them, and manage their sessions. */
export const moderator = ac.newRole({
  user: ['get', 'list', 'update', 'ban'],
  session: ['list', 'revoke'],
});

/** Admin: every default admin permission (incl. set-role, delete, impersonate). */
export const admin = ac.newRole({
  ...adminAc.statements,
});

/** Role map passed to the Better Auth admin plugin (server) and client. */
export const roles = { user, moderator, admin };
