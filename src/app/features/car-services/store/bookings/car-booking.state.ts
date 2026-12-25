import { Injectable, inject } from '@angular/core';
import { State, Action, StateContext, Selector } from '@ngxs/store';
import { tap, catchError } from 'rxjs/operators';
import { EMPTY, of } from 'rxjs';
import { CarBookingService } from '../../services/bookings/car-booking.service';
import { CarBookingActions } from './car-booking.actions';
import { CarBookingStateModel, carBookingStateDefaults } from './car-booking.models';
import {
  CarBooking,
  CarBookingCountByStatus,
  CarBookingStatus,
} from '@core/models/car-booking.model';
import { PaginationMeta } from '@core/models/api.model';
import { NotificationService } from '@core/services/notification.service';
import {
  BackgroundReloader,
  optimisticUpdate,
  optimisticUpdateMany,
  sentFields,
} from '@core/store/optimistic';

@State<CarBookingStateModel>({
  name: 'carBooking',
  defaults: carBookingStateDefaults,
})
@Injectable()
export class CarBookingState {
  private readonly carBookingService = inject(CarBookingService);
  private readonly notification = inject(NotificationService);

  private readonly reloader = new BackgroundReloader();

  // ─── Selectors ──────────────────────────────────────────────────────────────

  @Selector()
  static carBookings(state: CarBookingStateModel): CarBooking[] {
    return state.carBookings;
  }

  @Selector()
  static selectedCarBooking(state: CarBookingStateModel): CarBooking | null {
    return state.selectedCarBooking;
  }

  @Selector()
  static loading(state: CarBookingStateModel): boolean {
    return state.loading;
  }

  @Selector()
  static error(state: CarBookingStateModel): string | null {
    return state.error;
  }

  @Selector()
  static meta(state: CarBookingStateModel): PaginationMeta | null {
    return state.meta;
  }

  @Selector()
  static lastQueryParams(state: CarBookingStateModel) {
    return state.lastQueryParams;
  }

  @Selector()
  static countByStatus(state: CarBookingStateModel): CarBookingCountByStatus | null {
    return state.countByStatus;
  }

  @Selector()
  static countLoading(state: CarBookingStateModel): boolean {
    return state.countLoading;
  }

  @Selector()
  static confirmedCount(state: CarBookingStateModel): number {
    return state.countByStatus?.confirmedCount ?? 0;
  }

  @Selector()
  static totalCount(state: CarBookingStateModel): number {
    return state.countByStatus?.totalCount ?? 0;
  }

  // ─── Helper ─────────────────────────────────────────────────────────────────

  /**
   * Load the list again after a mutation. It does not set `loading`, so the table stays visible.
   * The reload waits for optimistic saves that are still in flight (see BackgroundReloader).
   */
  private reloadInBackground(ctx: StateContext<CarBookingStateModel>) {
    const lastQueryParams = ctx.getState().lastQueryParams;
    if (!lastQueryParams) {
      return EMPTY;
    }
    return this.reloader.reload(
      () => this.carBookingService.getCarBookings(lastQueryParams),
      (response) => ctx.patchState({ carBookings: response.data, meta: response.meta }),
    );
  }

  // ─── Load List ──────────────────────────────────────────────────────────────

  @Action(CarBookingActions.LoadCarBookings)
  loadCarBookings(
    ctx: StateContext<CarBookingStateModel>,
    action: CarBookingActions.LoadCarBookings,
  ) {
    // This load replaces a background reload that waits or is in flight.
    this.reloader.cancel();
    ctx.patchState({ loading: true, error: null, lastQueryParams: action.params });
    return this.carBookingService.getCarBookings(action.params).pipe(
      tap((response) => {
        ctx.dispatch(new CarBookingActions.LoadCarBookingsSuccess(response.data, response.meta));
      }),
      catchError((error) => {
        ctx.dispatch(
          new CarBookingActions.LoadCarBookingsFailure(
            error.message || 'Failed to load car bookings',
          ),
        );
        return of(error);
      }),
    );
  }

  @Action(CarBookingActions.LoadCarBookingsSuccess)
  loadCarBookingsSuccess(
    ctx: StateContext<CarBookingStateModel>,
    action: CarBookingActions.LoadCarBookingsSuccess,
  ) {
    ctx.patchState({
      carBookings: action.carBookings,
      meta: action.meta,
      loading: false,
      error: null,
    });
  }

  @Action(CarBookingActions.LoadCarBookingsFailure)
  loadCarBookingsFailure(
    ctx: StateContext<CarBookingStateModel>,
    action: CarBookingActions.LoadCarBookingsFailure,
  ) {
    ctx.patchState({ loading: false, error: action.error });
    this.notification.showError('Failed to load car bookings');
  }

  // ─── Count By Status ─────────────────────────────────────────────────────────

  @Action(CarBookingActions.LoadCountByStatus)
  loadCountByStatus(
    ctx: StateContext<CarBookingStateModel>,
    action: CarBookingActions.LoadCountByStatus,
  ) {
    ctx.patchState({ countLoading: true, countError: null });
    return this.carBookingService.getCountByStatus(action.params).pipe(
      tap((countByStatus) => {
        ctx.dispatch(new CarBookingActions.LoadCountByStatusSuccess(countByStatus));
      }),
      catchError((error) => {
        ctx.dispatch(
          new CarBookingActions.LoadCountByStatusFailure(
            error.message || 'Failed to load car booking counts',
          ),
        );
        return of(error);
      }),
    );
  }

  @Action(CarBookingActions.LoadCountByStatusSuccess)
  loadCountByStatusSuccess(
    ctx: StateContext<CarBookingStateModel>,
    action: CarBookingActions.LoadCountByStatusSuccess,
  ) {
    ctx.patchState({ countByStatus: action.countByStatus, countLoading: false, countError: null });
  }

  @Action(CarBookingActions.LoadCountByStatusFailure)
  loadCountByStatusFailure(
    ctx: StateContext<CarBookingStateModel>,
    action: CarBookingActions.LoadCountByStatusFailure,
  ) {
    ctx.patchState({ countLoading: false, countError: action.error });
  }

  // ─── Create ─────────────────────────────────────────────────────────────────

  @Action(CarBookingActions.CreateCarBooking)
  createCarBooking(
    ctx: StateContext<CarBookingStateModel>,
    action: CarBookingActions.CreateCarBooking,
  ) {
    // Not optimistic: the server creates the booking code and resolves the agency.
    // The row cannot show before the server answers. `loading` is the only sign
    // that the request is in flight, so it is on until then.
    ctx.patchState({ loading: true });
    return this.carBookingService.createCarBooking(action.dto).pipe(
      tap((carBooking) => {
        ctx.dispatch(new CarBookingActions.CreateCarBookingSuccess(carBooking));
      }),
      catchError((error) => {
        ctx.dispatch(
          new CarBookingActions.CreateCarBookingFailure(
            error.message || 'Failed to create car booking',
          ),
        );
        return of(error);
      }),
    );
  }

  @Action(CarBookingActions.CreateCarBookingSuccess)
  createCarBookingSuccess(ctx: StateContext<CarBookingStateModel>) {
    ctx.patchState({ loading: false, error: null });
    this.notification.showSuccess('Car booking created successfully');
    return this.reloadInBackground(ctx);
  }

  @Action(CarBookingActions.CreateCarBookingFailure)
  createCarBookingFailure(
    ctx: StateContext<CarBookingStateModel>,
    action: CarBookingActions.CreateCarBookingFailure,
  ) {
    // Not optimistic, so there is nothing to revert. Only a failed load writes `error`.
    ctx.patchState({ loading: false });
    this.notification.showError('Failed to create car booking');
  }

  // ─── Update ─────────────────────────────────────────────────────────────────

  @Action(CarBookingActions.UpdateCarBooking)
  updateCarBooking(
    ctx: StateContext<CarBookingStateModel>,
    action: CarBookingActions.UpdateCarBooking,
  ) {
    const fields = sentFields(action.dto);
    const priceChanged = 'sellingPrice' in fields || 'receivingPrice' in fields;

    return optimisticUpdate(ctx, {
      key: 'carBookings',
      id: action.id,
      changes: (current) => {
        const next: CarBooking = { ...current, ...fields };
        // Same rule as the server: a price change sets debt = selling price - receiving price.
        return priceChanged
          ? { ...next, debtAmount: next.sellingPrice - next.receivingPrice }
          : next;
      },
      request: this.carBookingService.updateCarBooking(action.id, action.dto),
    }).pipe(
      tap((carBooking) => {
        ctx.dispatch(new CarBookingActions.UpdateCarBookingSuccess(carBooking));
      }),
      catchError((error) => {
        ctx.dispatch(
          new CarBookingActions.UpdateCarBookingFailure(
            error.message || 'Failed to update car booking',
          ),
        );
        return of(error);
      }),
    );
  }

  @Action(CarBookingActions.UpdateCarBookingSuccess)
  updateCarBookingSuccess(
    ctx: StateContext<CarBookingStateModel>,
    action: CarBookingActions.UpdateCarBookingSuccess,
  ) {
    const state = ctx.getState();
    const carBookings = state.carBookings.map((b) =>
      b.id === action.carBooking.id ? action.carBooking : b,
    );
    ctx.patchState({
      carBookings,
      selectedCarBooking:
        state.selectedCarBooking?.id === action.carBooking.id
          ? action.carBooking
          : state.selectedCarBooking,
      loading: false,
      error: null,
    });
    this.notification.showSuccess('Car booking updated successfully');
  }

  @Action(CarBookingActions.UpdateCarBookingFailure)
  updateCarBookingFailure(
    ctx: StateContext<CarBookingStateModel>,
    action: CarBookingActions.UpdateCarBookingFailure,
  ) {
    // Keep the list visible. An optimistic change is already reverted.
    ctx.patchState({ loading: false });
    this.notification.showError('Failed to update car booking');
  }

  // ─── Cancel ─────────────────────────────────────────────────────────────────

  @Action(CarBookingActions.CancelCarBooking)
  cancelCarBooking(
    ctx: StateContext<CarBookingStateModel>,
    action: CarBookingActions.CancelCarBooking,
  ) {
    return optimisticUpdate(ctx, {
      key: 'carBookings',
      id: action.id,
      changes: { status: CarBookingStatus.CANCELLED },
      request: this.carBookingService.cancelCarBooking(action.id),
    }).pipe(
      tap((carBooking) => {
        ctx.dispatch(new CarBookingActions.CancelCarBookingSuccess(carBooking));
      }),
      catchError((error) => {
        ctx.dispatch(
          new CarBookingActions.CancelCarBookingFailure(
            error.message || 'Failed to cancel car booking',
          ),
        );
        return of(error);
      }),
    );
  }

  @Action(CarBookingActions.CancelCarBookingSuccess)
  cancelCarBookingSuccess(
    ctx: StateContext<CarBookingStateModel>,
    action: CarBookingActions.CancelCarBookingSuccess,
  ) {
    const state = ctx.getState();
    const carBookings = state.carBookings.map((b) =>
      b.id === action.carBooking.id ? action.carBooking : b,
    );
    ctx.patchState({ carBookings, loading: false, error: null });
    this.notification.showSuccess('Car booking cancelled successfully');
    return this.reloadInBackground(ctx);
  }

  @Action(CarBookingActions.CancelCarBookingFailure)
  cancelCarBookingFailure(
    ctx: StateContext<CarBookingStateModel>,
    action: CarBookingActions.CancelCarBookingFailure,
  ) {
    // Keep the list visible. An optimistic change is already reverted.
    ctx.patchState({ loading: false });
    this.notification.showError('Failed to cancel car booking');
  }

  // ─── Cancel Transfer ─────────────────────────────────────────────────────────

  @Action(CarBookingActions.CancelTransfer)
  cancelTransfer(
    ctx: StateContext<CarBookingStateModel>,
    action: CarBookingActions.CancelTransfer,
  ) {
    // The server cancels the original booking. The compensation booking is never in this list.
    return optimisticUpdate(ctx, {
      key: 'carBookings',
      id: action.id,
      changes: { status: CarBookingStatus.CANCELLED },
      request: this.carBookingService.cancelTransfer(action.id),
    }).pipe(
      tap((response) => {
        ctx.dispatch(new CarBookingActions.CancelTransferSuccess(response));
      }),
      catchError((error) => {
        ctx.dispatch(
          new CarBookingActions.CancelTransferFailure(error.message || 'Failed to cancel transfer'),
        );
        return of(error);
      }),
    );
  }

  @Action(CarBookingActions.CancelTransferSuccess)
  cancelTransferSuccess(
    ctx: StateContext<CarBookingStateModel>,
    action: CarBookingActions.CancelTransferSuccess,
  ) {
    const { originalBooking } = action.response;
    const carBookings = ctx
      .getState()
      .carBookings.map((b) => (b.id === originalBooking.id ? originalBooking : b));
    ctx.patchState({ carBookings, loading: false, error: null });
    this.notification.showSuccess('Transfer cancelled successfully');
    return this.reloadInBackground(ctx);
  }

  @Action(CarBookingActions.CancelTransferFailure)
  cancelTransferFailure(
    ctx: StateContext<CarBookingStateModel>,
    action: CarBookingActions.CancelTransferFailure,
  ) {
    // Keep the list visible. An optimistic change is already reverted.
    ctx.patchState({ loading: false });
    this.notification.showError('Failed to cancel transfer');
  }

  // ─── Bulk Payment Status ─────────────────────────────────────────────────────

  @Action(CarBookingActions.BulkUpdatePaymentStatus)
  bulkUpdatePaymentStatus(
    ctx: StateContext<CarBookingStateModel>,
    action: CarBookingActions.BulkUpdatePaymentStatus,
  ) {
    return optimisticUpdateMany(ctx, {
      key: 'carBookings',
      ids: action.dto.bookingIds,
      changes: { paymentStatus: action.dto.paymentStatus },
      request: this.carBookingService.bulkUpdatePaymentStatus(action.dto),
    }).pipe(
      tap((response) => {
        ctx.dispatch(new CarBookingActions.BulkUpdatePaymentStatusSuccess(response));
      }),
      catchError((error) => {
        // The optimistic change is already reverted.
        ctx.dispatch(
          new CarBookingActions.BulkUpdatePaymentStatusFailure(
            error.message || 'Failed to update payment status',
          ),
        );
        return of(error);
      }),
    );
  }

  @Action(CarBookingActions.BulkUpdatePaymentStatusSuccess)
  bulkUpdatePaymentStatusSuccess(ctx: StateContext<CarBookingStateModel>) {
    ctx.patchState({ loading: false, error: null });
    this.notification.showSuccess('Payment status updated successfully');
    return this.reloadInBackground(ctx);
  }

  @Action(CarBookingActions.BulkUpdatePaymentStatusFailure)
  bulkUpdatePaymentStatusFailure(
    ctx: StateContext<CarBookingStateModel>,
    action: CarBookingActions.BulkUpdatePaymentStatusFailure,
  ) {
    // Keep the list visible. An optimistic change is already reverted.
    ctx.patchState({ loading: false });
    this.notification.showError('Failed to update payment status');
  }

  // ─── Transfer ────────────────────────────────────────────────────────────────

  @Action(CarBookingActions.TransferCarBooking)
  transferCarBooking(
    ctx: StateContext<CarBookingStateModel>,
    action: CarBookingActions.TransferCarBooking,
  ) {
    // Not optimistic: the transferred row needs the transfer booking that the server creates.
    // The row cannot show before the server answers. `loading` is the only sign
    // that the request is in flight, so it is on until then.
    ctx.patchState({ loading: true });
    return this.carBookingService.transferToPartner(action.bookingId, action.dto).pipe(
      tap((response) => {
        ctx.dispatch(new CarBookingActions.TransferCarBookingSuccess(response));
      }),
      catchError((error) => {
        ctx.dispatch(
          new CarBookingActions.TransferCarBookingFailure(
            error.message || 'Failed to transfer car booking',
          ),
        );
        return of(error);
      }),
    );
  }

  @Action(CarBookingActions.TransferCarBookingSuccess)
  transferCarBookingSuccess(
    ctx: StateContext<CarBookingStateModel>,
    action: CarBookingActions.TransferCarBookingSuccess,
  ) {
    const state = ctx.getState();
    const carBookings = state.carBookings.map((b) =>
      b.id === action.response.originalBooking.id ? action.response.originalBooking : b,
    );
    ctx.patchState({
      carBookings,
      selectedCarBooking:
        state.selectedCarBooking?.id === action.response.originalBooking.id
          ? action.response.originalBooking
          : state.selectedCarBooking,
      loading: false,
      error: null,
    });
    this.notification.showSuccess('Car booking transferred successfully');
    return this.reloadInBackground(ctx);
  }

  @Action(CarBookingActions.TransferCarBookingFailure)
  transferCarBookingFailure(
    ctx: StateContext<CarBookingStateModel>,
    action: CarBookingActions.TransferCarBookingFailure,
  ) {
    // Not optimistic, so there is nothing to revert. Only a failed load writes `error`.
    ctx.patchState({ loading: false });
    this.notification.showError(action.error || 'Failed to transfer car booking');
  }

  // ─── Update Transfer Pricing ─────────────────────────────────────────────────

  @Action(CarBookingActions.UpdateTransferPricing)
  updateTransferPricing(
    ctx: StateContext<CarBookingStateModel>,
    action: CarBookingActions.UpdateTransferPricing,
  ) {
    // Not optimistic: the server calculates the prices of the transfer booking.
    // The row cannot show before the server answers. `loading` is the only sign
    // that the request is in flight, so it is on until then.
    ctx.patchState({ loading: true });
    return this.carBookingService.updateTransferPricing(action.originalBookingId, action.dto).pipe(
      tap((response) => {
        ctx.dispatch(new CarBookingActions.UpdateTransferPricingSuccess(response));
      }),
      catchError((error) => {
        ctx.dispatch(
          new CarBookingActions.UpdateTransferPricingFailure(
            error.message || 'Failed to update transfer pricing',
          ),
        );
        return of(error);
      }),
    );
  }

  @Action(CarBookingActions.UpdateTransferPricingSuccess)
  updateTransferPricingSuccess(
    ctx: StateContext<CarBookingStateModel>,
    action: CarBookingActions.UpdateTransferPricingSuccess,
  ) {
    const state = ctx.getState();
    const carBookings = state.carBookings.map((b) => {
      if (b.id === action.response.originalBooking.id) return action.response.originalBooking;
      if (b.id === action.response.transferBooking.id) return action.response.transferBooking;
      return b;
    });
    ctx.patchState({
      carBookings,
      selectedCarBooking:
        state.selectedCarBooking?.id === action.response.originalBooking.id
          ? action.response.originalBooking
          : state.selectedCarBooking,
      loading: false,
      error: null,
    });
    this.notification.showSuccess('Transfer pricing updated successfully');
    return this.reloadInBackground(ctx);
  }

  @Action(CarBookingActions.UpdateTransferPricingFailure)
  updateTransferPricingFailure(
    ctx: StateContext<CarBookingStateModel>,
    action: CarBookingActions.UpdateTransferPricingFailure,
  ) {
    // Not optimistic, so there is nothing to revert. Only a failed load writes `error`.
    ctx.patchState({ loading: false });
    this.notification.showError(action.error || 'Failed to update transfer pricing');
  }

  // ─── Update Original Pricing ─────────────────────────────────────────────────

  @Action(CarBookingActions.UpdateOriginalPricing)
  updateOriginalPricing(
    ctx: StateContext<CarBookingStateModel>,
    action: CarBookingActions.UpdateOriginalPricing,
  ) {
    return optimisticUpdate(ctx, {
      key: 'carBookings',
      id: action.originalBookingId,
      changes: {
        sellingPrice: action.dto.sellingPrice,
        receivingPrice: action.dto.receivingPrice,
        // Same rule as the server: debt = selling price - receiving price.
        debtAmount: action.dto.sellingPrice - action.dto.receivingPrice,
      },
      request: this.carBookingService.updateOriginalPricing(action.originalBookingId, action.dto),
    }).pipe(
      tap((response) => ctx.dispatch(new CarBookingActions.UpdateOriginalPricingSuccess(response))),
      catchError((error) => {
        ctx.dispatch(
          new CarBookingActions.UpdateOriginalPricingFailure(
            error.message || 'Failed to update original pricing',
          ),
        );
        return of(error);
      }),
    );
  }

  @Action(CarBookingActions.UpdateOriginalPricingSuccess)
  updateOriginalPricingSuccess(
    ctx: StateContext<CarBookingStateModel>,
    action: CarBookingActions.UpdateOriginalPricingSuccess,
  ) {
    const state = ctx.getState();
    const carBookings = state.carBookings.map((b) =>
      b.id === action.response.originalBooking.id ? action.response.originalBooking : b,
    );
    ctx.patchState({
      carBookings,
      selectedCarBooking:
        state.selectedCarBooking?.id === action.response.originalBooking.id
          ? action.response.originalBooking
          : state.selectedCarBooking,
      loading: false,
      error: null,
    });
    this.notification.showSuccess('Original pricing updated successfully');
    return this.reloadInBackground(ctx);
  }

  @Action(CarBookingActions.UpdateOriginalPricingFailure)
  updateOriginalPricingFailure(
    ctx: StateContext<CarBookingStateModel>,
    action: CarBookingActions.UpdateOriginalPricingFailure,
  ) {
    // Keep the list visible. An optimistic change is already reverted.
    ctx.patchState({ loading: false });
    this.notification.showError(action.error || 'Failed to update original pricing');
  }

  // ─── Select / Clear ──────────────────────────────────────────────────────────

  @Action(CarBookingActions.SelectCarBooking)
  selectCarBooking(
    ctx: StateContext<CarBookingStateModel>,
    action: CarBookingActions.SelectCarBooking,
  ) {
    ctx.patchState({ selectedCarBooking: action.carBooking });
  }

  @Action(CarBookingActions.ClearError)
  clearError(ctx: StateContext<CarBookingStateModel>) {
    ctx.patchState({ error: null });
  }
}
