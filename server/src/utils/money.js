/**
 * Deterministic minor-unit (paise/cents) money utilities using BigInt.
 * Prevents IEEE-754 floating-point errors in financial calculations.
 */

const SCALE = 2;
const FACTOR = 100n;

/**
 * Convert a decimal string, number, or Mongoose Decimal128 into integer minor units (BigInt).
 */
export const toMinorUnits = (value) => {
  if (value === null || value === undefined) return 0n;

  const raw = typeof value === 'object' && value._bsontype === 'Decimal128'
    ? value.toString()
    : String(value).trim();

  if (!raw) return 0n;

  const normalized = raw.replace(/,/g, '');
  const match = normalized.match(/^(-?)(\d+)(?:\.(\d+))?$/);
  if (!match) {
    throw new Error(`Invalid monetary amount: "${raw}"`);
  }

  const sign = match[1] === '-' ? -1n : 1n;
  const whole = BigInt(match[2]);
  const fracRaw = match[3] || '';
  const fracPadded = fracRaw.slice(0, SCALE).padEnd(SCALE, '0');
  const frac = BigInt(fracPadded);

  // Round half up if more than 2 decimals supplied
  let rounding = 0n;
  if (fracRaw.length > SCALE && Number(fracRaw[SCALE]) >= 5) {
    rounding = 1n;
  }

  return sign * (whole * FACTOR + frac + rounding);
};

/**
 * Convert BigInt minor units into a fixed 2-decimal string (e.g. "12500.50").
 */
export const minorToDecimalString = (minor) => {
  const value = BigInt(minor);
  const isNegative = value < 0n;
  const abs = isNegative ? -value : value;
  const whole = abs / FACTOR;
  const frac = (abs % FACTOR).toString().padStart(SCALE, '0');
  return `${isNegative ? '-' : ''}${whole}.${frac}`;
};

/**
 * Convert BigInt minor units into a rounded numeric value for API/chart display.
 * Authoritative sums are always computed in BigInt minor units first.
 */
export const minorToNumber = (minor) => Number(minorToDecimalString(minor));

/**
 * Convert any Decimal128/string/number into a fixed 2-decimal string.
 */
export const toDecimalString = (value) => minorToDecimalString(toMinorUnits(value));

/**
 * Sum an iterable of Decimal128/string/number values accurately.
 */
export const sumMinorUnits = (values) => {
  let total = 0n;
  for (const val of values) {
    total += toMinorUnits(val);
  }
  return total;
};

/**
 * Compute percentage change safely, explicitly handling zero previous-period amounts.
 */
export const calculateGrowth = (currentMinor, previousMinor) => {
  const current = BigInt(currentMinor);
  const previous = BigInt(previousMinor);
  const absoluteChangeMinor = current - previous;

  if (previous === 0n) {
    return {
      currentAmount: minorToNumber(current),
      previousAmount: 0,
      absoluteChange: minorToNumber(absoluteChangeMinor),
      percentageChange: null,
      status: current === 0n ? 'flat' : 'no_prior_baseline',
      explanation:
        current === 0n
          ? 'No activity in either period.'
          : 'Previous period was zero; percentage growth is undefined.',
    };
  }

  // Compute percentage with 2 decimal precision using scaled integer math
  const scaledPct = Number((absoluteChangeMinor * 10000n) / (previous < 0n ? -previous : previous)) / 100;

  return {
    currentAmount: minorToNumber(current),
    previousAmount: minorToNumber(previous),
    absoluteChange: minorToNumber(absoluteChangeMinor),
    percentageChange: scaledPct,
    status: scaledPct > 0 ? 'increase' : scaledPct < 0 ? 'decrease' : 'flat',
    explanation:
      scaledPct === 0
        ? 'Unchanged compared to the previous period.'
        : `${scaledPct > 0 ? 'Increased' : 'Decreased'} by ${Math.abs(scaledPct).toFixed(2)}% compared to the previous period.`,
  };
};
