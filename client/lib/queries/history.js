export const historyKeys = {
  all: ["trade-history"],

  lists: () => [...historyKeys.all, "list"],

  list: (filters) => [...historyKeys.lists(), filters],
};