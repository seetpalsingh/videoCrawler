/**
 * Toast Notification System
 * Simple, dependency-free toast notifications
 */

class ToastManager {
  constructor() {
    this.container = null;
    this.toasts = [];
    this.init();
  }

  init() {
    // Create toast container if it doesn't exist
    if (!document.getElementById('toast-container')) {
      this.container = document.createElement('div');
      this.container.id = 'toast-container';
      this.container.className = 'toast-container';
      document.body.appendChild(this.container);
    } else {
      this.container = document.getElementById('toast-container');
    }
  }

  /**
   * Show a toast notification
   * @param {string} type - Type of toast: 'info', 'success', 'warning', 'error'
   * @param {string} message - Message to display
   * @param {number} duration - Duration in ms (0 = no auto-dismiss)
   */
  show(type = 'info', message = '', duration = 5000) {
    const toast = this.createToast(type, message);
    this.container.appendChild(toast);
    this.toasts.push(toast);

    // Trigger animation
    setTimeout(() => {
      toast.classList.add('show');
    }, 10);

    // Auto-dismiss if duration is set
    if (duration > 0) {
      setTimeout(() => {
        this.dismiss(toast);
      }, duration);
    }

    return toast;
  }

  createToast(type, message) {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;

    const icon = this.getIcon(type);

    toast.innerHTML = `
      <div class="toast-icon">${icon}</div>
      <div class="toast-message">${message}</div>
      <button class="toast-close" aria-label="Close">&times;</button>
    `;

    // Add click handler for close button
    const closeBtn = toast.querySelector('.toast-close');
    closeBtn.addEventListener('click', () => this.dismiss(toast));

    return toast;
  }

  getIcon(type) {
    const icons = {
      info: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none">
        <path d="M10 0C4.48 0 0 4.48 0 10s4.48 10 10 10 10-4.48 10-10S15.52 0 10 0zm1 15H9V9h2v6zm0-8H9V5h2v2z" fill="currentColor"/>
      </svg>`,
      success: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none">
        <path d="M10 0C4.48 0 0 4.48 0 10s4.48 10 10 10 10-4.48 10-10S15.52 0 10 0zm-2 15l-5-5 1.41-1.41L8 12.17l7.59-7.59L17 6l-9 9z" fill="currentColor"/>
      </svg>`,
      warning: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none">
        <path d="M0 20h20L10 0 0 20zm11-2H9v-2h2v2zm0-4H9v-4h2v4z" fill="currentColor"/>
      </svg>`,
      error: `<svg width="20" height="20" viewBox="0 0 20 20" fill="none">
        <path d="M10 0C4.48 0 0 4.48 0 10s4.48 10 10 10 10-4.48 10-10S15.52 0 10 0zm1 15H9v-2h2v2zm0-4H9V5h2v6z" fill="currentColor"/>
      </svg>`
    };
    return icons[type] || icons.info;
  }

  dismiss(toast) {
    toast.classList.remove('show');
    toast.classList.add('hide');

    setTimeout(() => {
      if (toast.parentNode) {
        toast.parentNode.removeChild(toast);
      }
      const index = this.toasts.indexOf(toast);
      if (index > -1) {
        this.toasts.splice(index, 1);
      }
    }, 300);
  }

  // Convenience methods
  info(message, duration = 5000) {
    return this.show('info', message, duration);
  }

  success(message, duration = 5000) {
    return this.show('success', message, duration);
  }

  warning(message, duration = 5000) {
    return this.show('warning', message, duration);
  }

  error(message, duration = 7000) {
    return this.show('error', message, duration);
  }

  // Clear all toasts
  clearAll() {
    this.toasts.forEach(toast => this.dismiss(toast));
  }
}

// Create global instance
const toast = new ToastManager();

// Export for use in other scripts
if (typeof module !== 'undefined' && module.exports) {
  module.exports = toast;
}
