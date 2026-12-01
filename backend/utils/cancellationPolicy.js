function hoursUntil(date) {
  return (new Date(date).getTime() - Date.now()) / 3600000;
}

function touristCancellationPolicy(startDate, totalPrice) {
  const hours = hoursUntil(startDate);
  let feeRate = 1;
  let label = 'No refund';

  if (hours >= 72) {
    feeRate = 0;
    label = 'Full refund';
  } else if (hours >= 48) {
    feeRate = 0.2;
    label = '80% refund';
  } else if (hours >= 24) {
    feeRate = 0.5;
    label = '50% refund';
  }

  const cancellationFee = Number((Number(totalPrice || 0) * feeRate).toFixed(2));
  const refundAmount = Number((Number(totalPrice || 0) - cancellationFee).toFixed(2));
  return { hours, feeRate, cancellationFee, refundAmount, label };
}

function guideCancellationPolicy(startDate, totalPrice) {
  const hours = hoursUntil(startDate);
  let penaltyRate = 0;
  let label = 'No guide penalty';

  if (hours < 6) {
    penaltyRate = 0.25;
    label = '25% guide cancellation penalty';
  } else if (hours < 24) {
    penaltyRate = 0.15;
    label = '15% guide cancellation penalty';
  } else if (hours < 72) {
    penaltyRate = 0.1;
    label = '10% guide cancellation penalty';
  }

  return {
    hours,
    penaltyRate,
    penaltyAmount: Number((Number(totalPrice || 0) * penaltyRate).toFixed(2)),
    label
  };
}

module.exports = { touristCancellationPolicy, guideCancellationPolicy };
