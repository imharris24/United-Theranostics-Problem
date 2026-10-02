import mongoose from "mongoose";

function isTransactionUnsupported(err) {
  if (!err) return false;
  if (err.code === 20) return true;
  const message = String(err.message ?? "");
  return /Transaction numbers are only allowed|does not support (?:multi-)?transactions?/i.test(
    message
  );
}

export async function withTransactionSupported(fn) {
  const session = await mongoose.startSession();

  try {
    let result;

    await session.withTransaction(async () => {
      result = await fn(session);
    });

    return result;
  } catch (err) {
    if (!isTransactionUnsupported(err)) throw err;

    return fn(undefined);
  } finally {
    session.endSession();
  }
}
