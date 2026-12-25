import { PaginationMeta } from '@core/models/api.model';
import { User } from '@core/models';
import type { UserQueryParams } from '../models/user-management.model';

export interface UserManagementStateModel {
  users: User[];
  meta: PaginationMeta;
  loading: boolean;
  submitting: boolean;
  error: string | null;
  /** Query of the list on screen. A reload after a mutation uses it again. */
  lastQueryParams: UserQueryParams | null;
}

export const userManagementStateDefaults: UserManagementStateModel = {
  users: [],
  meta: { page: 1, limit: 10, total: 0, totalPages: 0 },
  loading: false,
  submitting: false,
  error: null,
  lastQueryParams: null,
};
