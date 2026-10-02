import { ERROR_CODES } from "../config/constants.js";

export class AppError extends Error {
  constructor(code, status, message) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = status;
    this.isOperational = true;
  }

  static badRequest(code, message) {
    return new AppError(code || ERROR_CODES.VALIDATION_ERROR, 400, message);
  }

  static unauthorized(message = "Authentication required.") {
    return new AppError(ERROR_CODES.AUTH_UNAUTHORIZED, 401, message);
  }

  static invalidCredentials(message = "Invalid email or password.") {
    return new AppError(ERROR_CODES.AUTH_INVALID_CREDENTIALS, 401, message);
  }

  static forbidden(message = "You do not have permission to perform this action.") {
    return new AppError(ERROR_CODES.AUTH_FORBIDDEN, 403, message);
  }

  static notFound(message = "The requested resource was not found.") {
    return new AppError(ERROR_CODES.NOT_FOUND, 404, message);
  }

  static conflict(code, message) {
    return new AppError(code || ERROR_CODES.CONFLICT, 409, message);
  }
}
