export const orderKeys = {
  all: ["orders"],

  lists: () => [...orderKeys.all, "list"],

  today: (params) => [...orderKeys.lists(), "today", params],
};