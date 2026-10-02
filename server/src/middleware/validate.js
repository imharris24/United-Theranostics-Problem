import { ERROR_CODES } from "../config/constants.js";
import { AppError } from "../utils/errors.js";

export function validate(schema) {
  return (req, _res, next) => {
    try {
      const parts = ["body", "query", "params"].filter((key) => schema[key]);

      for (const key of parts) {
        const input = req[key] ?? {};
        const result = schema[key].safeParse(input);

        if (!result.success) {
          const [first] = result.error.issues;
          const where = first?.path?.length ? `${first.path.join(".")}: ` : "";
          throw AppError.badRequest(
            ERROR_CODES.VALIDATION_ERROR,
            `${where}${first?.message ?? "Invalid request."}`
          );
        }

        req[key] = result.data;
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}
