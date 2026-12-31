/**
 * Date range resolver for Dashboard, Revenue, Expense, and Cash-Flow queries.
 * Uses UTC day boundaries for deterministic backend calculations.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

const startOfUtcDay = (date) =>
  new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 0, 0, 0, 0));

const endOfUtcDay = (date) =>
  new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 23, 59, 59, 999));

export const DATE_PRESETS = [
  'today',
  'this_week',
  'this_month',
  'last_month',
  'this_quarter',
  'this_year',
  'all_time',
  'custom',
];

export const resolveDateRange = ({ period = 'this_month', startDate, endDate, now = new Date() } = {}) => {
  const todayStart = startOfUtcDay(now);
  const todayEnd = endOfUtcDay(now);

  let start;
  let end;
  let prevStart;
  let prevEnd;
  let label = 'This Month';

  switch (period) {
    case 'today': {
      start = todayStart;
      end = todayEnd;
      prevStart = new Date(todayStart.getTime() - DAY_MS);
      prevEnd = new Date(todayEnd.getTime() - DAY_MS);
      label = 'Today';
      break;
    }

    case 'this_week': {
      const dayOfWeek = (now.getUTCDay() + 6) % 7; // Monday = 0
      start = new Date(todayStart.getTime() - dayOfWeek * DAY_MS);
      end = todayEnd;
      const span = end.getTime() - start.getTime();
      prevEnd = new Date(start.getTime() - 1);
      prevStart = startOfUtcDay(new Date(prevEnd.getTime() - span));
      label = 'This Week';
      break;
    }

    case 'last_month': {
      start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
      end = endOfUtcDay(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0)));
      prevStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 2, 1));
      prevEnd = endOfUtcDay(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 0)));
      label = 'Last Month';
      break;
    }

    case 'this_quarter': {
      const qStartMonth = Math.floor(now.getUTCMonth() / 3) * 3;
      start = new Date(Date.UTC(now.getUTCFullYear(), qStartMonth, 1));
      end = todayEnd;
      prevStart = new Date(Date.UTC(now.getUTCFullYear(), qStartMonth - 3, 1));
      prevEnd = endOfUtcDay(new Date(Date.UTC(now.getUTCFullYear(), qStartMonth, 0)));
      label = `Q${Math.floor(qStartMonth / 3) + 1} ${now.getUTCFullYear()}`;
      break;
    }

    case 'this_year': {
      start = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
      end = todayEnd;
      prevStart = new Date(Date.UTC(now.getUTCFullYear() - 1, 0, 1));
      prevEnd = endOfUtcDay(new Date(Date.UTC(now.getUTCFullYear() - 1, 11, 31)));
      label = `Year ${now.getUTCFullYear()}`;
      break;
    }

    case 'all_time': {
      start = new Date(Date.UTC(2000, 0, 1));
      end = todayEnd;
      prevStart = null;
      prevEnd = null;
      label = 'All Time';
      break;
    }

    case 'custom': {
      const parsedStart = startDate ? startOfUtcDay(new Date(startDate)) : null;
      const parsedEnd = endDate ? endOfUtcDay(new Date(endDate)) : null;
      if (!parsedStart || Number.isNaN(parsedStart.getTime()) || !parsedEnd || Number.isNaN(parsedEnd.getTime())) {
        throw new Error('Custom date range requires valid startDate and endDate');
      }
      if (parsedStart > parsedEnd) {
        throw new Error('startDate must be on or before endDate');
      }
      start = parsedStart;
      end = parsedEnd;
      const durationMs = end.getTime() - start.getTime() + 1;
      prevEnd = new Date(start.getTime() - 1);
      prevStart = startOfUtcDay(new Date(start.getTime() - durationMs));
      label = 'Custom Range';
      break;
    }

    case 'this_month':
    default: {
      start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
      end = todayEnd;
      prevStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
      prevEnd = endOfUtcDay(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0)));
      label = 'This Month';
      break;
    }
  }

  return {
    period,
    label,
    start,
    end,
    previousStart: prevStart,
    previousEnd: prevEnd,
  };
};

export const formatMonthKey = (date) => {
  const d = new Date(date);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};
