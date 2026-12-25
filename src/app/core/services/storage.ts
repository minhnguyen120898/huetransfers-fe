import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root',
})
export class StorageService {
  private readonly SELECTED_TOUR_KEY = 'selectedTourId';
  private readonly INSTALL_BANNER_DISMISSED_KEY = 'installBannerDismissedAt';

  getSelectedTourId(): string | null {
    try {
      return localStorage.getItem(this.SELECTED_TOUR_KEY);
    } catch (error) {
      console.error('Error reading from localStorage:', error);
      return null;
    }
  }

  setSelectedTourId(tourId: string | null): void {
    try {
      if (tourId) {
        localStorage.setItem(this.SELECTED_TOUR_KEY, tourId);
      } else {
        localStorage.removeItem(this.SELECTED_TOUR_KEY);
      }
    } catch (error) {
      console.error('Error writing to localStorage:', error);
    }
  }

  clearSelectedTourId(): void {
    try {
      localStorage.removeItem(this.SELECTED_TOUR_KEY);
    } catch (error) {
      console.error('Error clearing localStorage:', error);
    }
  }

  /** Time (ms since epoch) when the user closed the install banner, or null. */
  getInstallBannerDismissedAt(): number | null {
    try {
      const value = Number(localStorage.getItem(this.INSTALL_BANNER_DISMISSED_KEY));
      return Number.isFinite(value) && value > 0 ? value : null;
    } catch (error) {
      console.error('Error reading from localStorage:', error);
      return null;
    }
  }

  setInstallBannerDismissedAt(time: number): void {
    try {
      localStorage.setItem(this.INSTALL_BANNER_DISMISSED_KEY, String(time));
    } catch (error) {
      console.error('Error writing to localStorage:', error);
    }
  }
}
