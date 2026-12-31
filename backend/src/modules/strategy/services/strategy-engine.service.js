
import prisma from "../../../config/database.js";
import marketDataService from "../../market-data/market-data.service.js";
import { calculateLevels } from "./strategy-calculator.js";
import { submitEntryOrder } from "../../order/order.service.js";
class StrategyEngineService {
  constructor() {
    // One shared market stream per symbol.
    this.streams = new Map();

    // Find a strategy's symbol when stopping it.
    this.strategyIndex = new Map();

    // Frontend and other services can subscribe to price updates.
    this.priceSubscribers = new Set();
  }

  async initialize() {
    const runningStrategies = await prisma.tradingStrategy.findMany({
      where: { status: "RUNNING" },
    });

    for (const strategy of runningStrategies) {
      await this.registerStrategy(strategy);
    }

    console.log(
      `Strategy Engine initialized with ${runningStrategies.length} running strategies.`
    );
  }

  async registerStrategy(strategy) {
    if (strategy.status !== "RUNNING") return;

    const symbol = strategy.symbol.toUpperCase();

    let stream = this.streams.get(symbol);

    if (!stream) {
      stream = {
        strategies: new Map(),
        unsubscribe: null,
        connecting: null,
      };

      this.streams.set(symbol, stream);

      stream.connecting = marketDataService
        .subscribe(
          symbol,
          (priceData) => {
            this.handlePrice(symbol, priceData).catch((error) => {
              console.error("Strategy Engine error:", error);
            });
          },
          true
        )
        .then((unsubscribe) => {
          stream.unsubscribe = unsubscribe;
        })
        .catch((error) => {
          if (this.streams.get(symbol) === stream) {
            this.streams.delete(symbol);
          }

          throw error;
        });
    }

    stream.strategies.set(strategy.id, strategy);
    this.strategyIndex.set(strategy.id, symbol);

    if (stream.connecting) {
      await stream.connecting;
    }
  }

  unregisterStrategy(strategyId) {
    const symbol = this.strategyIndex.get(strategyId);

    if (!symbol) return;

    const stream = this.streams.get(symbol);

    if (!stream) {
      this.strategyIndex.delete(strategyId);
      return;
    }

    stream.strategies.delete(strategyId);
    this.strategyIndex.delete(strategyId);

    if (stream.strategies.size === 0) {
      stream.unsubscribe?.();
      this.streams.delete(symbol);
    }
  }

  subscribeToPrices(callback) {
    this.priceSubscribers.add(callback);

    // Return unsubscribe function.
    return () => {
      this.priceSubscribers.delete(callback);
    };
  }

  isStrategyRegistered(strategyId) {
    return this.strategyIndex.has(strategyId);
  }

  getLatestPrices() {
    const prices = [];

    for (const symbol of this.streams.keys()) {
      const latestPrice = marketDataService.getLatestPrice(
        symbol,
        true
      );

      if (latestPrice) {
        prices.push(latestPrice);
      }
    }

    return prices;
  }

  async handlePrice(symbol, priceData) {
    const stream = this.streams.get(symbol);

    if (!stream) return;

    // Broadcast price to registered subscribers.
    for (const subscriber of this.priceSubscribers) {
      try {
        subscriber(priceData);
      } catch (error) {
        console.error("Price subscriber error:", error);
      }
    }

    // Continue evaluating trading strategies.
    const strategies = [...stream.strategies.values()];

    for (const strategy of strategies) {
      await this.evaluateStrategy(strategy, priceData.price);
    }
  }


  async evaluateStrategy(strategy, currentPrice) {
    if (strategy.status !== "RUNNING") return;

    // Activate the upper ladder when its main trigger is reached.
    if (
      strategy.upperEnabled &&
      strategy.upperTriggerStatus === "WAITING" &&
      currentPrice >= Number(strategy.upperTrigger)
    ) {
      await this.activateTrigger(strategy, "UPPER");
    }

    // Activate the lower ladder when its main trigger is reached.
    if (
      strategy.lowerEnabled &&
      strategy.lowerTriggerStatus === "WAITING" &&
      currentPrice <= Number(strategy.lowerTrigger)
    ) {
      await this.activateTrigger(strategy, "LOWER");
    }

    // Evaluate the upper ladder independently.
    if (
      strategy.upperEnabled &&
      strategy.upperTriggerStatus === "ACTIVATED"
    ) {
      await this.evaluateLadderLevels(
        strategy,
        currentPrice,
        "UPPER"
      );
    }

    // Evaluate the lower ladder independently.
    if (
      strategy.lowerEnabled &&
      strategy.lowerTriggerStatus === "ACTIVATED"
    ) {
      await this.evaluateLadderLevels(
        strategy,
        currentPrice,
        "LOWER"
      );
    }
  }




  async activateTrigger(strategy, triggerType) {
    const isUpper = triggerType === "UPPER";

    const direction = isUpper ? "LONG" : "SHORT";

    const triggerPrice = Number(
      isUpper ? strategy.upperTrigger : strategy.lowerTrigger
    );

    const orderCount = isUpper
      ? strategy.upperOrderCount
      : strategy.lowerOrderCount;

    const spacingMode = isUpper
      ? strategy.upperSpacingMode
      : strategy.lowerSpacingMode;

    const spacingValue = Number(
      isUpper ? strategy.upperSpacingValue : strategy.lowerSpacingValue
    );

    const capital = Number(
      isUpper ? strategy.upperCapital : strategy.lowerCapital
    );

    const takeProfitMode = isUpper
      ? strategy.upperTakeProfitMode
      : strategy.lowerTakeProfitMode;

    const takeProfitValue = Number(
      isUpper
        ? strategy.upperTakeProfitValue
        : strategy.lowerTakeProfitValue
    );

    const stopLossMode = isUpper
      ? strategy.upperStopLossMode
      : strategy.lowerStopLossMode;

    const stopLossValue = Number(
      isUpper
        ? strategy.upperStopLossValue
        : strategy.lowerStopLossValue
    );

    const executionCycle = strategy.executionCycle;

    const levels = calculateLevels({
      triggerPrice,
      orderCount,
      spacingMode,
      spacingValue,
      direction,
      takeProfitMode,
      takeProfitValue,
      stopLossMode,
      stopLossValue,
    });

    const amountPerLevel = capital / orderCount;

    const statusField = isUpper
      ? "upperTriggerStatus"
      : "lowerTriggerStatus";

    const enabledField = isUpper
      ? "upperEnabled"
      : "lowerEnabled";

    const activatedAtField = isUpper
      ? "upperActivatedAt"
      : "lowerActivatedAt";

    const activated = await prisma.$transaction(async (tx) => {
      const result = await tx.tradingStrategy.updateMany({
        where: {
          id: strategy.id,
          status: "RUNNING",
          executionCycle,
          [statusField]: "WAITING",
          [enabledField]: true,
        },
        data: {
          [statusField]: "ACTIVATED",
          [activatedAtField]: new Date(),
        },
      });

      if (result.count !== 1) {
        return false;
      }

      await tx.strategyLevel.createMany({
        data: levels.map((level) => ({
          strategyId: strategy.id,
          executionCycle,
          side: level.side,
          levelNumber: level.level,
          price: level.price.toFixed(12),
          amount: amountPerLevel.toFixed(12),
          takeProfitPrice: level.takeProfitPrice.toFixed(12),
          stopLossPrice: level.stopLossPrice.toFixed(12),
        })),
      });

      return true;
    });

    if (!activated) return;

    strategy[statusField] = "ACTIVATED";
    strategy[activatedAtField] = new Date();

    console.log(
      `${triggerType} (${direction}) trigger activated for ${strategy.symbol}. Cycle ${executionCycle}. ${levels.length} levels saved.`
    );
  }


  async evaluateLadderLevels(strategy, currentPrice, triggerType) {
    const isUpper = triggerType === "UPPER";

    const side = isUpper ? "BUY" : "SELL";

    const executionCycle = strategy.executionCycle;

    // Fetch levels belonging to this activated ladder and cycle.
    const levels = await prisma.strategyLevel.findMany({
      where: {
        strategyId: strategy.id,
        executionCycle,
        side,
      },
      orderBy: {
        levelNumber: "asc",
      },
    });

    for (const level of levels) {

      const currentStrategy = await prisma.tradingStrategy.findFirst({
        where: {
          id: strategy.id,
          userId: strategy.userId,
        },
        select: {
          status: true,
          executionCycle: true,
        },
      });

      if (
        !currentStrategy ||
        currentStrategy.status !== "RUNNING" ||
        currentStrategy.executionCycle !== executionCycle
      ) {
        console.log(
          `Strategy ${strategy.id} is stopped or its execution cycle changed. Remaining entry orders skipped.`
        );

        return;
      }

      const levelPrice = Number(level.price);

      // Check whether this individual level's price has been reached.
      const priceReached = isUpper
        ? currentPrice >= levelPrice
        : currentPrice <= levelPrice;

      if (!priceReached) {
        continue;
      }

      try {
        const order = await submitEntryOrder({
          userId: strategy.userId,
          strategyId: strategy.id,
          strategyLevelId: level.id,
          exchangeAccountId: strategy.exchangeAccountId,
        });

        console.log(
          `Entry order submitted: strategy=${strategy.id}, ladder=${triggerType}, level=${level.levelNumber}, price=${levelPrice}, order=${order.id}, status=${order.status}`
        );
      } catch (error) {
        // A P2002 means another execution already created
        // the ENTRY record for this level and cycle.
        if (error.code === "P2002") {
          continue;
        }

        // An existing order also means this level must not be resubmitted.
        if (error.statusCode === 409 || error.status === 409) {
          continue;
        }

        console.error(
          `Entry submission failed: strategy=${strategy.id}, ladder=${triggerType}, level=${level.levelNumber}:`,
          error.message
        );
      }
    }
  }


}

const strategyEngineService = new StrategyEngineService();

export default strategyEngineService;
