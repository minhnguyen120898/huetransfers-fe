import { Injectable, inject } from '@angular/core';
import { State, Action, StateContext, Selector } from '@ngxs/store';
import { tap, catchError } from 'rxjs/operators';
import { EMPTY, of } from 'rxjs';
import { ExpenseService } from '../../services/expenses/expense.service';
import { ExpenseActions } from './expense.actions';
import { ExpenseStateModel, expenseStateDefaults } from './expense.models';
import { Expense, ExpenseSummary } from '@core/models/car-booking.model';
import { PaginationMeta } from '@core/models/api.model';
import { NotificationService } from '@core/services/notification.service';
import {
  BackgroundReloader,
  optimisticAdd,
  optimisticRemove,
  optimisticUpdate,
  sentFields,
} from '@core/store/optimistic';

@State<ExpenseStateModel>({
  name: 'expense',
  defaults: expenseStateDefaults,
})
@Injectable()
export class ExpenseState {
  private readonly expenseService = inject(ExpenseService);
  private readonly notification = inject(NotificationService);

  private readonly reloader = new BackgroundReloader();

  @Selector()
  static expenses(state: ExpenseStateModel): Expense[] {
    return state.expenses;
  }

  @Selector()
  static summary(state: ExpenseStateModel): ExpenseSummary | null {
    return state.summary;
  }

  @Selector()
  static loading(state: ExpenseStateModel): boolean {
    return state.loading;
  }

  @Selector()
  static summaryLoading(state: ExpenseStateModel): boolean {
    return state.summaryLoading;
  }

  @Selector()
  static error(state: ExpenseStateModel): string | null {
    return state.error;
  }

  @Selector()
  static meta(state: ExpenseStateModel): PaginationMeta | null {
    return state.meta;
  }

  @Selector()
  static lastQueryParams(state: ExpenseStateModel) {
    return state.lastQueryParams;
  }

  /** Sync the summary and the list with the server after a mutation. The table stays visible. */
  private refresh(ctx: StateContext<ExpenseStateModel>) {
    const state = ctx.getState();
    if (state.summary) {
      ctx.dispatch(new ExpenseActions.LoadExpenseSummary(state.summary.year, state.summary.month));
    }
    return this.reloadInBackground(ctx);
  }

  /**
   * Load the list again after a mutation. It does not set `loading`, so the table stays visible.
   * The reload waits for optimistic saves that are still in flight (see BackgroundReloader).
   */
  private reloadInBackground(ctx: StateContext<ExpenseStateModel>) {
    const lastQueryParams = ctx.getState().lastQueryParams;
    if (!lastQueryParams) {
      return EMPTY;
    }
    return this.reloader.reload(
      () => this.expenseService.getExpenses(lastQueryParams),
      (response) => ctx.patchState({ expenses: response.data, meta: response.meta }),
    );
  }

  @Action(ExpenseActions.LoadExpenses)
  loadExpenses(ctx: StateContext<ExpenseStateModel>, action: ExpenseActions.LoadExpenses) {
    // This load replaces a background reload that waits or is in flight.
    this.reloader.cancel();
    ctx.patchState({ loading: true, error: null, lastQueryParams: action.params });
    return this.expenseService.getExpenses(action.params).pipe(
      tap((response) => {
        ctx.dispatch(new ExpenseActions.LoadExpensesSuccess(response.data, response.meta));
      }),
      catchError((error) => {
        ctx.dispatch(
          new ExpenseActions.LoadExpensesFailure(error.message || 'Failed to load expenses'),
        );
        return of(error);
      }),
    );
  }

  @Action(ExpenseActions.LoadExpensesSuccess)
  loadExpensesSuccess(
    ctx: StateContext<ExpenseStateModel>,
    action: ExpenseActions.LoadExpensesSuccess,
  ) {
    ctx.patchState({ expenses: action.expenses, meta: action.meta, loading: false, error: null });
  }

  @Action(ExpenseActions.LoadExpensesFailure)
  loadExpensesFailure(
    ctx: StateContext<ExpenseStateModel>,
    action: ExpenseActions.LoadExpensesFailure,
  ) {
    ctx.patchState({ loading: false, error: action.error });
    this.notification.showError('Failed to load expenses');
  }

  @Action(ExpenseActions.LoadExpenseSummary)
  loadExpenseSummary(
    ctx: StateContext<ExpenseStateModel>,
    action: ExpenseActions.LoadExpenseSummary,
  ) {
    ctx.patchState({ summaryLoading: true });
    return this.expenseService.getExpenseSummary(action.year, action.month).pipe(
      tap((summary) => {
        ctx.dispatch(new ExpenseActions.LoadExpenseSummarySuccess(summary));
      }),
      catchError((error) => {
        ctx.dispatch(
          new ExpenseActions.LoadExpenseSummaryFailure(
            error.message || 'Failed to load expense summary',
          ),
        );
        return of(error);
      }),
    );
  }

  @Action(ExpenseActions.LoadExpenseSummarySuccess)
  loadExpenseSummarySuccess(
    ctx: StateContext<ExpenseStateModel>,
    action: ExpenseActions.LoadExpenseSummarySuccess,
  ) {
    ctx.patchState({ summary: action.summary, summaryLoading: false });
  }

  @Action(ExpenseActions.LoadExpenseSummaryFailure)
  loadExpenseSummaryFailure(ctx: StateContext<ExpenseStateModel>) {
    ctx.patchState({ summaryLoading: false });
  }

  @Action(ExpenseActions.CreateExpense)
  createExpense(ctx: StateContext<ExpenseStateModel>, action: ExpenseActions.CreateExpense) {
    const now = new Date().toISOString();

    return optimisticAdd(ctx, {
      key: 'expenses',
      draft: {
        ...action.dto,
        note: action.dto.note ?? null,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      request: this.expenseService.createExpense(action.dto),
      position: 'start',
      // The new row shows immediately only when the list on screen will contain it.
      query: ctx.getState().lastQueryParams,
    }).pipe(
      tap((expense) => {
        ctx.dispatch(new ExpenseActions.CreateExpenseSuccess(expense));
      }),
      catchError((error) => {
        ctx.dispatch(
          new ExpenseActions.CreateExpenseFailure(error.message || 'Failed to create expense'),
        );
        return of(error);
      }),
    );
  }

  @Action(ExpenseActions.CreateExpenseSuccess)
  createExpenseSuccess(ctx: StateContext<ExpenseStateModel>) {
    ctx.patchState({ loading: false, error: null });
    this.notification.showSuccess('Expense created successfully');
    return this.refresh(ctx);
  }

  @Action(ExpenseActions.CreateExpenseFailure)
  createExpenseFailure(
    ctx: StateContext<ExpenseStateModel>,
    action: ExpenseActions.CreateExpenseFailure,
  ) {
    // The optimistic change is already reverted. Keep the list visible.
    ctx.patchState({ loading: false });
    this.notification.showError('Failed to create expense');
  }

  @Action(ExpenseActions.UpdateExpense)
  updateExpense(ctx: StateContext<ExpenseStateModel>, action: ExpenseActions.UpdateExpense) {
    return optimisticUpdate(ctx, {
      key: 'expenses',
      id: action.id,
      changes: sentFields(action.dto),
      request: this.expenseService.updateExpense(action.id, action.dto),
    }).pipe(
      tap((expense) => {
        ctx.dispatch(new ExpenseActions.UpdateExpenseSuccess(expense));
      }),
      catchError((error) => {
        ctx.dispatch(
          new ExpenseActions.UpdateExpenseFailure(error.message || 'Failed to update expense'),
        );
        return of(error);
      }),
    );
  }

  @Action(ExpenseActions.UpdateExpenseSuccess)
  updateExpenseSuccess(
    ctx: StateContext<ExpenseStateModel>,
    action: ExpenseActions.UpdateExpenseSuccess,
  ) {
    const state = ctx.getState();
    const expenses = state.expenses.map((e) => (e.id === action.expense.id ? action.expense : e));
    ctx.patchState({ expenses, loading: false, error: null });
    this.notification.showSuccess('Expense updated successfully');
    return this.refresh(ctx);
  }

  @Action(ExpenseActions.UpdateExpenseFailure)
  updateExpenseFailure(
    ctx: StateContext<ExpenseStateModel>,
    action: ExpenseActions.UpdateExpenseFailure,
  ) {
    // The optimistic change is already reverted. Keep the list visible.
    ctx.patchState({ loading: false });
    this.notification.showError('Failed to update expense');
  }

  @Action(ExpenseActions.DeleteExpense)
  deleteExpense(ctx: StateContext<ExpenseStateModel>, action: ExpenseActions.DeleteExpense) {
    return optimisticRemove(ctx, {
      key: 'expenses',
      id: action.id,
      request: this.expenseService.deleteExpense(action.id),
    }).pipe(
      tap(() => {
        ctx.dispatch(new ExpenseActions.DeleteExpenseSuccess(action.id));
      }),
      catchError((error) => {
        ctx.dispatch(
          new ExpenseActions.DeleteExpenseFailure(error.message || 'Failed to delete expense'),
        );
        return of(error);
      }),
    );
  }

  @Action(ExpenseActions.DeleteExpenseSuccess)
  deleteExpenseSuccess(
    ctx: StateContext<ExpenseStateModel>,
    action: ExpenseActions.DeleteExpenseSuccess,
  ) {
    const expenses = ctx.getState().expenses.filter((e) => e.id !== action.id);
    ctx.patchState({ expenses, loading: false, error: null });
    this.notification.showSuccess('Expense deleted successfully');
    return this.refresh(ctx);
  }

  @Action(ExpenseActions.DeleteExpenseFailure)
  deleteExpenseFailure(
    ctx: StateContext<ExpenseStateModel>,
    action: ExpenseActions.DeleteExpenseFailure,
  ) {
    // The optimistic change is already reverted. Keep the list visible.
    ctx.patchState({ loading: false });
    this.notification.showError('Failed to delete expense');
  }

  @Action(ExpenseActions.SelectExpense)
  selectExpense(ctx: StateContext<ExpenseStateModel>, action: ExpenseActions.SelectExpense) {
    ctx.patchState({ selectedExpense: action.expense });
  }
}
