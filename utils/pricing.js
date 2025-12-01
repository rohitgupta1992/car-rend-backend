// utils/pricing.js
function calculateFare(pricing, startDate, endDate) {
  const start = new Date(startDate);
  const end = new Date(endDate);

  const diffMs = end - start;
  if (diffMs <= 0) {
    throw new Error('Invalid date range');
  }

  const hours = Math.ceil(diffMs / (1000 * 60 * 60));
  const sameDay = start.toDateString() === end.toDateString();

  // Rule:
  // - Same calendar date => hourly
  // - Date change ho gaya => daily
  if (sameDay && hours <= 24) {
    const amount = hours * pricing.hourly;
    return {
      pricingType: 'hourly',
      hours,
      days: 0,
      amount,
    };
  } else {
    const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
    const amount = days * pricing.daily;
    return {
      pricingType: 'daily',
      hours,
      days,
      amount,
    };
  }
}

module.exports = { calculateFare };
