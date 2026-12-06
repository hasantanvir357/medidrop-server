import { createAccessControl } from 'better-auth/plugins/access';
import {
  defaultStatements,
  adminAc,
} from 'better-auth/plugins/admin/access';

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
