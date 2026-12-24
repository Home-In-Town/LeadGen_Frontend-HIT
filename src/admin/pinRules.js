// Client-side mirror of the backend PIN policy so mistakes show before a round trip.
// The server is still the authority.
const isSequential = (s) => {
  let up = true;
  let down = true;
  for (let i = 1; i < s.length; i += 1) {
    const d = Number(s[i]) - Number(s[i - 1]);
    if (d !== 1) up = false;
    if (d !== -1) down = false;
  }
  return up || down;
};

export function validateNewPin({ currentPin, newPin, confirmPin }) {
  const errors = {};
  if (!/^\d{4,6}$/.test(currentPin || '')) errors.currentPin = 'Enter your current PIN';
  if (!/^\d{6}$/.test(newPin || '')) errors.newPin = 'New PIN must be exactly 6 digits';
  else if (newPin === currentPin) errors.newPin = 'New PIN must differ from the current PIN';
  else if (/^(\d)\1+$/.test(newPin)) errors.newPin = 'Do not use the same digit repeated';
  else if (isSequential(newPin)) errors.newPin = 'Do not use a sequence like 123456';
  if (!errors.newPin && newPin !== confirmPin) errors.confirmPin = 'PINs do not match';
  return errors;
}
// Temporary PIN a superadmin sets for an agency admin: exactly 6 digits, not all the same, not a sequence.
export function validateTempPin(pin) {
  if (!/^\d{6}$/.test(pin || '')) return 'PIN must be exactly 6 digits';
  if (/^(\d)\1+$/.test(pin)) return 'Do not use the same digit repeated';
  if (isSequential(pin)) return 'Do not use a sequence like 123456';
  return '';
}
