export const strategyKeys = {
  all: ["strategies"],

  lists: () => [...strategyKeys.all, "list"],

  details: () => [...strategyKeys.all, "detail"],

  detail: (strategyId) => [
    ...strategyKeys.details(),
    strategyId,
  ],

  monitoring: () => [
    ...strategyKeys.all,
    "monitoring",
  ],
};