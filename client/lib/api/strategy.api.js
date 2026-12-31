import api from "../api";

export const createStrategy = async (strategyData) => {
  const response = await api.post(
    "/api/strategies/create",
    strategyData
  );

  return response.data;
};

export const getUserStrategies = async () => {
  const response = await api.get("/api/strategies");

  return response.data;
};

export const getStrategyById = async (strategyId) => {
  const response = await api.get(`/api/strategies/${strategyId}`);

  return response.data;
};

export const updateStrategy = async ({
  strategyId,
  strategyData,
}) => {
  const response = await api.patch(
    `/api/strategies/${strategyId}`,
    strategyData
  );

  return response.data;
};

export const deleteStrategy = async (strategyId) => {
  const response = await api.delete(
    `/api/strategies/${strategyId}`
  );

  return response.data;
};

export const startStrategy = async (strategyId) => {
  const response = await api.patch(
    `/api/strategies/${strategyId}/start`
  );

  return response.data;
};

export const stopStrategy = async (strategyId) => {
  const response = await api.patch(
    `/api/strategies/${strategyId}/stop`
  );

  return response.data;
};

export const resetStrategyTriggers = async (strategyId) => {
  const response = await api.patch(
    `/api/strategies/${strategyId}/reset-triggers`
  );

  return response.data;
};

export const getDashboardMonitoring = async () => {
  const response = await api.get(
    "/api/strategies/dashboard/monitoring"
  );

  return response.data;
};