
import {
    syncActiveOrders,
    reconcileUncertainOrders,
    syncActiveOcoOrders,
    recoverMissingOcoOrders,
} from "../modules/order/order.service.js";

const SYNC_INTERVAL = 5000;
const RECONCILIATION_INTERVAL = 30000;
const OCO_SYNC_INTERVAL = 10000;
const OCO_RECOVERY_INTERVAL = 30000;

let monitoringInterval = null;
let reconciliationInterval = null;
let ocoSyncInterval = null;
let ocoRecoveryInterval = null;

let isSyncing = false;

// Shared execution lock prevents background jobs from overlapping.
const runJob = async (jobName, jobFunction) => {
    if (isSyncing) return;

    isSyncing = true;

    try {
        const result = await jobFunction();

        const hasActivity = Object.values(result || {}).some(
            (value) => typeof value === "number" && value > 0
        );

        if (hasActivity) {
            console.log(`${jobName} completed:`, result);
        }
    } catch (error) {
        console.error(`${jobName} error:`, error.message);
    } finally {
        isSyncing = false;
    }
};

export const startOrderMonitor = () => {
    if (monitoringInterval) {
        console.log("Order monitor is already running.");
        return;
    }

    console.log("Order monitor started.");

    // 1. Synchronize active entry orders.
    const runSync = () =>
        runJob(
            "Order synchronization",
            syncActiveOrders
        );

    // 2. Reconcile uncertain entry submissions.
    const runReconciliation = () =>
        runJob(
            "Order reconciliation",
            reconcileUncertainOrders
        );

    // 3. Synchronize active OCO orders.
    const runOcoSync = () =>
        runJob(
            "OCO synchronization",
            syncActiveOcoOrders
        );

    // 4. Recover terminal entry orders missing TP/SL protection.
    const runOcoRecovery = () =>
        runJob(
            "OCO protection recovery",
            recoverMissingOcoOrders
        );

    // Run initial synchronization immediately.
    runSync();

    // Regular entry synchronization every 5 seconds.
    monitoringInterval = setInterval(
        runSync,
        SYNC_INTERVAL
    );

    // Reconcile uncertain entries every 30 seconds.
    reconciliationInterval = setInterval(
        runReconciliation,
        RECONCILIATION_INTERVAL
    );

    // Synchronize OCO orders every 10 seconds.
    ocoSyncInterval = setInterval(
        runOcoSync,
        OCO_SYNC_INTERVAL
    );

    // Recover missing TP/SL protection every 30 seconds.
    ocoRecoveryInterval = setInterval(
        runOcoRecovery,
        OCO_RECOVERY_INTERVAL
    );
};

export const stopOrderMonitor = () => {
    if (monitoringInterval) {
        clearInterval(monitoringInterval);
        monitoringInterval = null;
    }

    if (reconciliationInterval) {
        clearInterval(reconciliationInterval);
        reconciliationInterval = null;
    }

    if (ocoSyncInterval) {
        clearInterval(ocoSyncInterval);
        ocoSyncInterval = null;
    }

    if (ocoRecoveryInterval) {
        clearInterval(ocoRecoveryInterval);
        ocoRecoveryInterval = null;
    }

    console.log("Order monitor stopped.");
};
