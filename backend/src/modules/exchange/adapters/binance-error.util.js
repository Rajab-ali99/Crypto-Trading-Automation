
const DEFINITIVE_REJECTION_ERRORS = new Set([
    "BadRequestError",
    "UnauthorizedError",
    "ForbiddenError",
]);

const UNCERTAIN_ERRORS = new Set([
    "NetworkError",
    "ServerError",
    "TooManyRequestsError",
    "RateLimitBanError",
]);

export const classifyBinanceError = (error) => {
    if (!error) {
        return "UNCERTAIN";
    }

    const errorName = error.name;
    const errorCode = Number(error.code);

    // Binance could not find the requested order.
    if (
        errorName === "NotFoundError" ||
        errorCode === -2013
    ) {
        return "NOT_FOUND";
    }

    // Binance or its API layer explicitly rejected the request.
    if (DEFINITIVE_REJECTION_ERRORS.has(errorName)) {
        return "DEFINITE_REJECTION";
    }

    // The request's outcome cannot safely be determined.
    if (UNCERTAIN_ERRORS.has(errorName)) {
        return "UNCERTAIN";
    }

    // Unknown errors must never trigger an automatic resubmission.
    return "UNCERTAIN";
};
