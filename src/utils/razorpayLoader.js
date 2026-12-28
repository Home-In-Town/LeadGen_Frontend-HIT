// Loads Razorpay Checkout on demand. One shared attempt at a time; a failed one is forgotten so the next click retries.
export const CHECKOUT_SRC = 'https://checkout.razorpay.com/v1/checkout.js';
const TIMEOUT_MS = 20000;
let pending = null;

export function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  if (pending) return pending;
  pending = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    let timer = null;
    const fail = () => {
      clearTimeout(timer);
      script.remove();
      pending = null;
      reject(new Error('Could not load the payment window. Check your connection and try again.'));
    };
    timer = setTimeout(fail, TIMEOUT_MS);
    script.src = CHECKOUT_SRC;
    script.async = true;
    script.onload = () => {
      if (!window.Razorpay) { fail(); return; }
      clearTimeout(timer);
      pending = null;
      resolve(window.Razorpay);
    };
    script.onerror = fail;
    document.body.appendChild(script);
  });
  return pending;
}
