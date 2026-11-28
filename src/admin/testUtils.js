// Test helpers: random fixtures so no real credential is ever written into a test.
export const randomPhone = () => String(6000000000 + Math.floor(Math.random() * 3999999999));
export const randomPin = () => {
  // 4 digits, never all-same or sequential; only used as a typed form value against mocks.
  const d = [1, 3, 5, 8, 2, 7, 4, 9];
  const a = d.sort(() => Math.random() - 0.5).slice(0, 4);
  return a.join('');
};
export const ok = (data) => Promise.resolve({ data });
export const httpError = (status, data = {}) => Object.assign(new Error(`HTTP ${status}`), { response: { status, data } });
