import { ERROR_CODES } from "../config/constants.js";
import { AppError } from "../utils/errors.js";

export function authorize(...roles) {
  const allowed = roles.flat().filter(Boolean);

  return (req, _res, next) => {
    if (!req.user) {
      return next(AppError.unauthorized());
    }

    if (allowed.length > 0 && !allowed.includes(req.user.role)) {
      return next(
        new AppError(
          ERROR_CODES.AUTH_FORBIDDEN,
          403,
          "You do not have permission to perform this action."
        )
      );
    }

    next();
  };
}
