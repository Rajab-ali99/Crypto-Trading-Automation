
const roundPrice = (value) => Number(value.toFixed(12));

const calculateLevels = ({
  triggerPrice,
  orderCount,
  spacingMode,
  spacingValue,
  direction,
  takeProfitMode,
  takeProfitValue,
  stopLossMode,
  stopLossValue,
}) => {
  const trigger = Number(triggerPrice);
  const count = Number(orderCount);
  const spacing = Number(spacingValue);
  const takeProfit = Number(takeProfitValue);
  const stopLoss = Number(stopLossValue);

  // Validate entry configuration
  if (!Number.isFinite(trigger) || trigger <= 0) {
    throw new Error("Trigger price must be greater than zero");
  }

  if (!Number.isInteger(count) || count < 1) {
    throw new Error("Order count must be a positive integer");
  }

  if (!Number.isFinite(spacing) || spacing <= 0) {
    throw new Error("Spacing value must be greater than zero");
  }

  if (!["LONG", "SHORT"].includes(direction)) {
    throw new Error("Direction must be LONG or SHORT");
  }

  if (!["FIXED", "PERCENTAGE"].includes(spacingMode)) {
    throw new Error("Invalid spacing mode");
  }

  if (spacingMode === "PERCENTAGE" && spacing >= 100) {
    throw new Error("Percentage spacing must be less than 100");
  }

  // Validate TP configuration
  if (!["FIXED", "PERCENTAGE"].includes(takeProfitMode)) {
    throw new Error("Invalid take profit mode");
  }

  if (!Number.isFinite(takeProfit) || takeProfit <= 0) {
    throw new Error("Take profit value must be greater than zero");
  }

  if (takeProfitMode === "PERCENTAGE" && takeProfit >= 100) {
    throw new Error("Take profit percentage must be less than 100");
  }

  // Validate SL configuration
  if (!["FIXED", "PERCENTAGE"].includes(stopLossMode)) {
    throw new Error("Invalid stop loss mode");
  }

  if (!Number.isFinite(stopLoss) || stopLoss <= 0) {
    throw new Error("Stop loss value must be greater than zero");
  }

  if (stopLossMode === "PERCENTAGE" && stopLoss >= 100) {
    throw new Error("Stop loss percentage must be less than 100");
  }

  // Determine entry order side
  const side = direction === "LONG" ? "BUY" : "SELL";

  const levels = [];
  let previousPrice = trigger;

  for (let i = 0; i < count; i += 1) {
    let price;

    // First order is exactly at the trigger price
    if (i === 0) {
      price = trigger;
    } else if (spacingMode === "FIXED") {
      price = direction === "LONG"
        ? previousPrice + spacing
        : previousPrice - spacing;
    } else {
      const rate = spacing / 100;

      price = direction === "LONG"
        ? previousPrice * (1 + rate)
        : previousPrice * (1 - rate);
    }

    price = roundPrice(price);

    if (!Number.isFinite(price) || price <= 0) {
      throw new Error("Calculated entry price must be greater than zero");
    }

    // Calculate TP
    let takeProfitPrice;

    if (takeProfitMode === "FIXED") {
      takeProfitPrice = direction === "LONG"
        ? price + takeProfit
        : price - takeProfit;
    } else {
      const rate = takeProfit / 100;

      takeProfitPrice = direction === "LONG"
        ? price * (1 + rate)
        : price * (1 - rate);
    }

    // Calculate SL
    let stopLossPrice;

    if (stopLossMode === "FIXED") {
      stopLossPrice = direction === "LONG"
        ? price - stopLoss
        : price + stopLoss;
    } else {
      const rate = stopLoss / 100;

      stopLossPrice = direction === "LONG"
        ? price * (1 - rate)
        : price * (1 + rate);
    }

    takeProfitPrice = roundPrice(takeProfitPrice);
    stopLossPrice = roundPrice(stopLossPrice);

    if (
      !Number.isFinite(takeProfitPrice) ||
      takeProfitPrice <= 0
    ) {
      throw new Error("Calculated take profit price must be greater than zero");
    }

    if (
      !Number.isFinite(stopLossPrice) ||
      stopLossPrice <= 0
    ) {
      throw new Error("Calculated stop loss price must be greater than zero");
    }

    levels.push({
      level: i + 1,
      direction,
      side,
      price,
      takeProfitPrice,
      stopLossPrice,
    });

    previousPrice = price;
  }

  return levels;
};

export { calculateLevels };
