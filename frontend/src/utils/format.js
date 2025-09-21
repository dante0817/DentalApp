// src/utils/format.js
export function currency(n, currencyCode = 'PHP', locale = 'en-PH') {
  // coerce, handle "1,200", null/undefined, NaN
  const value = Number(String(n ?? 0).replace(/,/g, ''))
  if (!isFinite(value)) return '₱0.00'
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency: currencyCode }).format(value)
  } catch {
    // ultra-safe fallback (Intl or currency code issue)
    const abs = Math.abs(value).toFixed(2)
    const out = `₱${abs}`
    return value < 0 ? `-${out}` : out
  }
}
