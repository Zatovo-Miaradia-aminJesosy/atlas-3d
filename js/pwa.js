/**
 * PWA Service Worker Registration & Android Chrome Install Prompt Manager
 */
class PwaManager {
  constructor(onStatusChange) {
    this.deferredPrompt = null;
    this.onStatusChange = onStatusChange || (() => {});
    this.init();
  }

  init() {
    // Register service worker when served over http/https (not file://)
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.deferredPrompt = e;
      this.onStatusChange('installable');
    });

    window.addEventListener('appinstalled', () => {
      this.deferredPrompt = null;
      this.onStatusChange('installed');
    });
  }

  async promptInstall() {
    if (!this.deferredPrompt) {
      return { triggered: false };
    }
    this.deferredPrompt.prompt();
    const choice = await this.deferredPrompt.userChoice;
    this.deferredPrompt = null;
    this.onStatusChange(choice.outcome === 'accepted' ? 'installed' : 'dismissed');
    return { triggered: true, outcome: choice.outcome };
  }
}

window.PwaManager = PwaManager;
