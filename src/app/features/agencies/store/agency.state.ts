import { Injectable, inject } from '@angular/core';
import { State, Action, StateContext, Selector } from '@ngxs/store';
import { tap, catchError, switchMap } from 'rxjs/operators';
import { of } from 'rxjs';
import { AgencyService } from '../services/agency.service';
import { AgencyActions } from './agency.actions';
import { AgencyStateModel, agencyStateDefaults } from './agency.models';
import { TravelAgency } from '@core/models/partner.model';
import { PaginationMeta } from '@core/models/api.model';
import { NotificationService } from '@core/services/notification.service';
import {
  BackgroundReloader,
  optimisticAdd,
  optimisticRemove,
  optimisticUpdate,
  replaceById,
} from '@core/store/optimistic';

@State<AgencyStateModel>({
  name: 'agencies',
  defaults: agencyStateDefaults,
})
@Injectable()
export class AgencyState {
  private readonly agencyService = inject(AgencyService);
  private readonly notificationService = inject(NotificationService);
  private readonly reloader = new BackgroundReloader();

  // Selectors
  @Selector()
  static agencies(state: AgencyStateModel): TravelAgency[] {
    return state.agencies;
  }

  @Selector()
  static selectedAgency(state: AgencyStateModel): TravelAgency | null {
    return state.selectedAgency;
  }

  @Selector()
  static loading(state: AgencyStateModel): boolean {
    return state.loading;
  }

  @Selector()
  static error(state: AgencyStateModel): string | null {
    return state.error;
  }

  @Selector()
  static meta(state: AgencyStateModel): PaginationMeta | null {
    return state.meta;
  }

  // Actions
  @Action(AgencyActions.LoadAgencies)
  loadAgencies(ctx: StateContext<AgencyStateModel>, action: AgencyActions.LoadAgencies) {
    // This load replaces a background reload that waits or is in flight.
    this.reloader.cancel();
    ctx.patchState({ loading: true, error: null, lastQueryParams: action.params ?? null });

    return this.agencyService.getAgencies(action.params).pipe(
      tap((response) => {
        ctx.patchState({
          agencies: response.data,
          meta: response.meta,
          loading: false,
        });
      }),
      catchError((error) => {
        ctx.patchState({
          loading: false,
          error: error.message || 'Failed to load agencies',
        });
        this.notificationService.showError('Failed to load agencies');
        return of(null);
      }),
    );
  }

  @Action(AgencyActions.LoadAgencyById)
  loadAgencyById(ctx: StateContext<AgencyStateModel>, action: AgencyActions.LoadAgencyById) {
    ctx.patchState({ loading: true, error: null });

    return this.agencyService.getAgencyById(action.id).pipe(
      tap((agency) => {
        ctx.patchState({
          selectedAgency: agency,
          loading: false,
        });
      }),
      catchError((error) => {
        ctx.patchState({
          loading: false,
          error: error.message || 'Failed to load agency',
        });
        this.notificationService.showError('Failed to load agency');
        return of(null);
      }),
    );
  }

  @Action(AgencyActions.CreateAgency)
  createAgency(ctx: StateContext<AgencyStateModel>, action: AgencyActions.CreateAgency) {
    const now = new Date().toISOString();

    return optimisticAdd(ctx, {
      key: 'agencies',
      position: 'start',
      draft: {
        ...action.data,
        note: action.data.note ?? '',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      request: this.agencyService.createAgency(action.data),
      query: ctx.getState().lastQueryParams,
    }).pipe(
      switchMap((agency) => {
        const state = ctx.getState();
        ctx.patchState({
          agencies: replaceById(state.agencies, agency),
          loading: false,
        });
        this.notificationService.showSuccess('Agency created successfully');

        // Sync the page and the total with the server. The table stays visible.
        // The reload is part of this action: NGXS ignores `patchState` after the handler ends.
        const query = ctx.getState().lastQueryParams ?? undefined;
        return this.reloader.reload(
          () => this.agencyService.getAgencies(query),
          (response) => ctx.patchState({ agencies: response.data, meta: response.meta }),
        );
      }),
      catchError(() => {
        // The optimistic change is already reverted. Keep the list visible.
        ctx.patchState({ loading: false });
        this.notificationService.showError('Failed to create agency');
        return of(null);
      }),
    );
  }

  @Action(AgencyActions.UpdateAgency)
  updateAgency(ctx: StateContext<AgencyStateModel>, action: AgencyActions.UpdateAgency) {
    return optimisticUpdate(ctx, {
      key: 'agencies',
      id: action.id,
      changes: action.data,
      request: this.agencyService.updateAgency(action.id, action.data),
    }).pipe(
      tap((updatedAgency) => {
        const state = ctx.getState();
        const agencies = state.agencies.map((agency) =>
          agency.id === action.id ? updatedAgency : agency,
        );
        ctx.patchState({
          agencies,
          selectedAgency:
            state.selectedAgency?.id === action.id ? updatedAgency : state.selectedAgency,
          loading: false,
        });
        this.notificationService.showSuccess('Agency updated successfully');
      }),
      catchError(() => {
        // The optimistic change is already reverted. Keep the list visible.
        ctx.patchState({ loading: false });
        this.notificationService.showError('Failed to update agency');
        return of(null);
      }),
    );
  }

  @Action(AgencyActions.DeleteAgency)
  deleteAgency(ctx: StateContext<AgencyStateModel>, action: AgencyActions.DeleteAgency) {
    return optimisticRemove(ctx, {
      key: 'agencies',
      id: action.id,
      request: this.agencyService.deleteAgency(action.id),
    }).pipe(
      tap(() => {
        const state = ctx.getState();
        const agencies = state.agencies.filter((agency) => agency.id !== action.id);
        ctx.patchState({
          agencies,
          selectedAgency: state.selectedAgency?.id === action.id ? null : state.selectedAgency,
          loading: false,
        });
        this.notificationService.showSuccess('Agency deleted successfully');
      }),
      catchError(() => {
        // The optimistic change is already reverted. Keep the list visible.
        ctx.patchState({ loading: false });
        this.notificationService.showError('Failed to delete agency');
        return of(null);
      }),
    );
  }

  @Action(AgencyActions.ToggleAgencyActiveStatus)
  toggleActiveStatus(
    ctx: StateContext<AgencyStateModel>,
    action: AgencyActions.ToggleAgencyActiveStatus,
  ) {
    return optimisticUpdate(ctx, {
      key: 'agencies',
      id: action.id,
      changes: { isActive: action.isActive },
      request: this.agencyService.toggleActiveStatus(action.id, action.isActive),
    }).pipe(
      tap((updatedAgency) => {
        const state = ctx.getState();
        const agencies = state.agencies.map((agency) =>
          agency.id === action.id ? updatedAgency : agency,
        );
        ctx.patchState({
          agencies,
          selectedAgency:
            state.selectedAgency?.id === action.id ? updatedAgency : state.selectedAgency,
          loading: false,
        });
        this.notificationService.showSuccess(
          `Agency ${action.isActive ? 'activated' : 'deactivated'} successfully`,
        );
      }),
      catchError(() => {
        // The optimistic change is already reverted. Keep the list visible.
        ctx.patchState({ loading: false });
        this.notificationService.showError('Failed to update agency status');
        return of(null);
      }),
    );
  }

  @Action(AgencyActions.SelectAgency)
  selectAgency(ctx: StateContext<AgencyStateModel>, action: AgencyActions.SelectAgency) {
    ctx.patchState({ selectedAgency: action.agency });
  }

  @Action(AgencyActions.ClearAgencyError)
  clearError(ctx: StateContext<AgencyStateModel>) {
    ctx.patchState({ error: null });
  }
}
