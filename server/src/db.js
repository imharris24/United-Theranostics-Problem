import mongoose from "mongoose";

mongoose.connection.on("connected", () => {
  console.log("[db] connected");
});
mongoose.connection.on("error", (err) => {
  console.error(`[db] error: ${err.message}`);
});

export async function connectDB(uri) {
  mongoose.set("strictQuery", true);

  for (let attempt = 1; attempt <= 10; attempt++) {
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
      console.log(`[db] connected: ${mongoose.connection.host}/${mongoose.connection.name}`);
      return;
    } catch (err) {
      console.error(`[db] attempt ${attempt}/10 failed: ${err.message}`);
      if (attempt === 1) {
        console.error("[db] set MONGODB_URI in server/.env (Atlas connection string or local mongod)");
      }
      await new Promise((r) => setTimeout(r, 3000));
    }
  }

  console.error("[db] giving up for now; mongoose will reconnect when the DB becomes available");
}
