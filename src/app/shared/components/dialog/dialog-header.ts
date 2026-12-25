import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { SheetDragDirective } from '@shared/directives/sheet-drag.directive';
import { PHONE_QUERY } from '@core/config/breakpoints';

@Component({
  selector: 'app-dialog-header',
  imports: [MatDialogModule, MatIconModule, MatButtonModule, SheetDragDirective],
  template: `
    <!-- On phones the dialog is a bottom sheet. Drag the header down to close it. -->
    <div
      appSheetDrag
      sheetDragTarget=".mat-mdc-dialog-surface"
      [sheetDragMedia]="phoneQuery"
      [sheetDragDisabled]="!canDismiss"
      (sheetDismiss)="dismiss()"
    >
      <div class="lg-dialog-grabber hidden" aria-hidden="true"><div class="lg-grabber"></div></div>
      <div
        class="lg-dialog-header h-18 flex items-center justify-between py-4 px-6 w-full border-b border-input-border"
      >
        <ng-content select="app-dialog-header-left"></ng-content>
        <h2
          mat-dialog-title
          class="max-w-[calc(100%-64px)] overflow-hidden text-ellipsis whitespace-nowrap"
        >
          {{ title() }}
        </h2>
        <div class="flex items-center gap-2">
          <ng-content select="app-dialog-header-right"></ng-content>
          @if (hasCloseButton()) {
            <button
              mat-mini-fab
              class="flat-style-mini-fab neutral"
              mat-dialog-close
              aria-label="Close"
            >
              <mat-icon>close</mat-icon>
            </button>
          }
        </div>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DialogHeader {
  private readonly dialogRef = inject(MatDialogRef, { optional: true });
  protected readonly phoneQuery = PHONE_QUERY;

  public readonly title = input<string>('');
  public readonly hasCloseButton = input<boolean>(true);

  /** A dialog that must be answered (disableClose) cannot be dragged away. */
  protected get canDismiss(): boolean {
    return !!this.dialogRef && !this.dialogRef.disableClose;
  }

  protected dismiss(): void {
    this.dialogRef?.close();
  }
}
