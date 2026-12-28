// Display-only GST maths in integer paise (round half up, same as the server). The server's figures are authoritative.

// "1000" or "1000.50" -> paise. null for anything that is not a plain amount with at most 2 decimals.
export function toPaise(value) {
  const m = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(String(value ?? '').trim());
  return m ? Number(m[1]) * 100 + Number((m[2] || '').padEnd(2, '0')) : null;
}

export function gstBreakdown(creditPaise, gstPercent) {
  const gstPaise = Math.floor((creditPaise * gstPercent + 50) / 100);
  return { creditPaise, gstPaise, payPaise: creditPaise + gstPaise };
}
