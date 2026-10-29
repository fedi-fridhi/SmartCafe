import { SetMetadata } from '@nestjs/common';
import type { UserRole } from '../users/user.entity.js';

export const ROLES_KEY = 'roles';

/** Décorateur @Roles('gerant') — à combiner avec JwtCookieGuard puis RolesGuard. */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
