import { Provider } from '@angular/core';
import { MAT_DIALOG_DEFAULT_OPTIONS, MatDialogConfig } from '@angular/material/dialog';
import { PHONE_QUERY } from './breakpoints';

/** Time the mobile bottom sheet needs to slide in and out (see styles/mobile/_material.scss). */
const SHEET_ENTER_MS = 560;
const SHEET_EXIT_MS = 240;

function isSheetViewport(): boolean {
  return typeof window !== 'undefined' && window.matchMedia(PHONE_QUERY).matches;
}

/**
 * Dialog defaults that follow the viewport.
 *
 * On phones a dialog is a bottom sheet with a longer slide animation. Material removes
 * the dialog after `exitAnimationDuration`, so that value must cover the slide.
 * MatDialog copies the defaults when a dialog opens. The getters run at that moment,
 * so the values match the viewport at open time. Wider screens keep the Material defaults.
 */
function createDialogDefaults(): MatDialogConfig {
  const defaults = new MatDialogConfig();
  const desktopEnter = defaults.enterAnimationDuration;
  const desktopExit = defaults.exitAnimationDuration;

  Object.defineProperties(defaults, {
    enterAnimationDuration: {
      enumerable: true,
      get: () => (isSheetViewport() ? SHEET_ENTER_MS : desktopEnter),
    },
    exitAnimationDuration: {
      enumerable: true,
      get: () => (isSheetViewport() ? SHEET_EXIT_MS : desktopExit),
    },
  });

  return defaults;
}

export function provideDialogMotion(): Provider {
  return { provide: MAT_DIALOG_DEFAULT_OPTIONS, useFactory: createDialogDefaults };
}
