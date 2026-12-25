import { DestroyRef, Directive, ElementRef, inject, input, output } from '@angular/core';
import { MOBILE_QUERY } from '@core/config/breakpoints';

/** Movement that turns a press into a drag. */
const DRAG_START_PX = 6;
/** Drag distance that closes the sheet. */
const DISMISS_DISTANCE_PX = 110;
/** A quick flick closes the sheet after a shorter distance. */
const FLICK_DISTANCE_PX = 28;
const FLICK_VELOCITY_PX_PER_MS = 0.55;
const DISMISS_DURATION_MS = 200;

/**
 * Drag a bottom sheet down to close it.
 *
 * Put the directive on the drag zone (grabber or header). `sheetDragTarget` is the
 * element that moves: an element, or a selector for the closest ancestor.
 * The directive only works while `sheetDragMedia` matches (default: the mobile shell width).
 */
@Directive({
  selector: '[appSheetDrag]',
  host: {
    '(pointerdown)': 'onPointerDown($event)',
  },
})
export class SheetDragDirective {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly sheetDragTarget = input<HTMLElement | string>();
  readonly sheetDragDisabled = input(false);
  /** Media query for the widths where the target is a bottom sheet. */
  readonly sheetDragMedia = input(MOBILE_QUERY);
  readonly sheetDismiss = output<void>();

  private target: HTMLElement | null = null;
  private pointerId: number | null = null;
  private startY = 0;
  private startTime = 0;
  private dragging = false;

  // The pointer can leave the drag zone during a drag (a fast flick does this at once).
  // The directive follows it on the document until the press ends.
  private readonly onPointerMove = (event: PointerEvent) => this.handlePointerMove(event);
  private readonly onPointerEnd = (event: PointerEvent) => this.handlePointerEnd(event);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stopTracking());
  }

  onPointerDown(event: PointerEvent): void {
    if (
      this.sheetDragDisabled() ||
      (event.pointerType === 'mouse' && event.button !== 0) ||
      !window.matchMedia(this.sheetDragMedia()).matches
    ) {
      return;
    }

    this.target = this.resolveTarget();
    this.pointerId = event.pointerId;
    this.startY = event.clientY;
    this.startTime = event.timeStamp;
    this.dragging = false;

    document.addEventListener('pointermove', this.onPointerMove);
    document.addEventListener('pointerup', this.onPointerEnd);
    document.addEventListener('pointercancel', this.onPointerEnd);
  }

  private handlePointerMove(event: PointerEvent): void {
    if (event.pointerId !== this.pointerId || !this.target) {
      return;
    }

    const distance = event.clientY - this.startY;

    if (!this.dragging) {
      if (distance < DRAG_START_PX) {
        return;
      }
      this.dragging = true;
      this.target.style.transition = 'none';
    }

    // Down: follow the finger. Up: resist, the sheet is already fully open.
    const offset = distance > 0 ? distance : distance * 0.12;
    this.target.style.transform = `translate3d(0, ${offset}px, 0)`;
  }

  private handlePointerEnd(event: PointerEvent): void {
    if (event.pointerId !== this.pointerId) {
      return;
    }

    this.stopTracking();

    const target = this.target;
    const wasDragging = this.dragging;
    const distance = event.clientY - this.startY;
    const velocity = distance / Math.max(event.timeStamp - this.startTime, 1);

    this.pointerId = null;
    this.target = null;
    this.dragging = false;

    if (!wasDragging || !target) {
      return;
    }

    this.suppressNextClick();

    const dismiss =
      event.type === 'pointerup' &&
      (distance > DISMISS_DISTANCE_PX ||
        (distance > FLICK_DISTANCE_PX && velocity > FLICK_VELOCITY_PX_PER_MS));

    if (dismiss) {
      target.style.transition = `transform ${DISMISS_DURATION_MS}ms cubic-bezier(0.5, 0, 0.9, 0.4)`;
      target.style.transform = 'translate3d(0, 105%, 0)';
      setTimeout(() => this.sheetDismiss.emit(), DISMISS_DURATION_MS);
      return;
    }

    // Not far enough: spring back.
    target.style.transition = 'transform 480ms var(--lg-spring-soft)';
    target.style.transform = '';
    target.addEventListener('transitionend', () => (target.style.transition = ''), { once: true });
  }

  private stopTracking(): void {
    document.removeEventListener('pointermove', this.onPointerMove);
    document.removeEventListener('pointerup', this.onPointerEnd);
    document.removeEventListener('pointercancel', this.onPointerEnd);
  }

  private resolveTarget(): HTMLElement | null {
    const target = this.sheetDragTarget();
    if (target instanceof HTMLElement) {
      return target;
    }
    return target ? this.host.nativeElement.closest<HTMLElement>(target) : this.host.nativeElement;
  }

  /** The release of a drag must not also press the control under the finger. */
  private suppressNextClick(): void {
    const stop = (click: Event) => {
      click.stopPropagation();
      click.preventDefault();
    };
    document.addEventListener('click', stop, { capture: true, once: true });
    setTimeout(() => document.removeEventListener('click', stop, true), 0);
  }
}
