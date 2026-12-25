import { TravelAgency } from '@core/models/partner.model';
import { PaginationMeta } from '@core/models/api.model';
import type { AgencyQueryParams } from '../services/agency.service';

export interface AgencyStateModel {
  agencies: TravelAgency[];
  selectedAgency: TravelAgency | null;
  loading: boolean;
  error: string | null;
  meta: PaginationMeta | null;
  /** Query of the list on screen. A reload after a mutation uses it again. */
  lastQueryParams: AgencyQueryParams | null;
}

export const agencyStateDefaults: AgencyStateModel = {
  agencies: [],
  selectedAgency: null,
  loading: false,
  error: null,
  meta: null,
  lastQueryParams: null,
};
