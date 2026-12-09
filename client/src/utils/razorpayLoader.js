const RAZORPAY_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';

let loadPromise = null;

/**
 * Dynamically loads Razorpay Standard Checkout script once on demand.
 * @returns {Promise<boolean>}
 */
export function loadRazorpayScript() {
  if (typeof window === 'undefined') {
    return Promise.resolve(false);
  }
  if (typeof window.Razorpay === 'function') {
    return Promise.resolve(true);
  }
  if (loadPromise) {
    return loadPromise;
  }

  loadPromise = new Promise((resolve) => {
    const existingScript = document.querySelector(`script[src="${RAZORPAY_SCRIPT_URL}"]`);
    if (existingScript) {
      if (typeof window.Razorpay === 'function') {
        resolve(true);
        return;
      }
      existingScript.addEventListener(
        'load',
        () => resolve(typeof window.Razorpay === 'function'),
        { once: true }
      );
      existingScript.addEventListener(
        'error',
        () => {
          loadPromise = null;
          resolve(false);
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = RAZORPAY_SCRIPT_URL;
    script.async = true;
    script.onload = () => {
      const loaded = typeof window.Razorpay === 'function';
      if (!loaded) loadPromise = null;
      resolve(loaded);
    };
    script.onerror = () => {
      loadPromise = null;
      resolve(false);
    };
    document.body.appendChild(script);
  });

  return loadPromise;
}
