// Charge units are independent of Intl's display rounding (which can render HUF with no decimals).
// Stripe zero-decimal list: https://docs.stripe.com/currencies#zero-decimal; other ISO exponents
// retain catalog precision without asserting Stripe availability for that currency.
const CURRENCY_MINOR_UNIT_DIGITS: Readonly<Record<string, number>> = {
  BIF: 0, CLP: 0, DJF: 0, GNF: 0, JPY: 0, KMF: 0, KRW: 0, MGA: 0,
  PYG: 0, RWF: 0, VND: 0, VUV: 0, XAF: 0, XOF: 0, XPF: 0,
  BHD: 3, IQD: 3, JOD: 3, KWD: 3, LYD: 3, OMR: 3, TND: 3,
  CLF: 4, UYW: 4,
};

// ISK/UGX retain two Stripe source decimals; HUF/TWD payout restrictions do not change charge units.
// This selector does not validate provider availability, charge divisibility or payout amounts.
export function currencyMinorUnitDigits(currency: string): number {
  return CURRENCY_MINOR_UNIT_DIGITS[currency.toUpperCase()] ?? 2;
}
