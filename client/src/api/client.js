import axios from "axios";

const FRIENDLY_MESSAGES = {
  AUTH_INVALID_CREDENTIALS: "Invalid email or password.",
  AUTH_UNAUTHORIZED: "Please sign in to continue.",
  AUTH_FORBIDDEN: "You do not have permission to do that.",
  USER_NOT_FOUND: "That user could not be found.",
  KPASS_NOT_FOUND: "That KPass could not be found.",
  KPASS_INVALID: "The KPass definition is invalid.",
  AVAILABILITY_INVALID: "Those slots are outside working hours.",
  SCHEDULE_CONFLICT: "The selected schedule is no longer available.",
  SCHEDULE_NOT_FOUND: "That schedule could not be found.",
  INVALID_TIME_RANGE: "That time range is not valid.",
  INVALID_DURATION: "Durations must be multiples of 15 minutes.",
  RESOURCE_UNAVAILABLE: "A required resource is unavailable for that time.",
  NOT_FOUND: "That resource could not be found.",
  RATE_LIMITED: "Too many attempts. Please wait a moment and try again.",
  PAYLOAD_TOO_LARGE: "That request was too large.",
  INTERNAL_ERROR: "Something went wrong. Please try again.",
  NETWORK: "Cannot reach the server. Please check your connection.",
};

export class ApiError extends Error {
  constructor({ code, message, status, serverMessage }) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.serverMessage = serverMessage;
  }
}

export const api = axios.create({
  baseURL: "/api",
  withCredentials: true,
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (!error.response) {
      return Promise.reject(
        new ApiError({
          code: "NETWORK",
          message: FRIENDLY_MESSAGES.NETWORK,
          status: 0,
          serverMessage: "Network error.",
        })
      );
    }

    const code = error.response.data?.error?.code ?? "INTERNAL_ERROR";
    const serverMessage =
      error.response.data?.error?.message ?? "Something went wrong.";

    return Promise.reject(
      new ApiError({
        code,
        message: FRIENDLY_MESSAGES[code] ?? serverMessage,
        status: error.response.status,
        serverMessage,
      })
    );
  }
);

export function errorMessage(error, fallback = "Something went wrong.") {
  if (error instanceof ApiError) return error.message;
  if (typeof error === "string") return error;
  return error?.message ?? fallback;
}
