import dns from "node:dns";
import mongoose from "mongoose";

// Some machines advertise a loopback DNS (127.0.0.1) that refuses queries,
// which breaks mongodb+srv lookups. Fall back to public resolvers.
export function fixDNSServers() {
  const usable = dns.getServers().filter((s) => !s.startsWith("127.") && s !== "::1");
  const next = usable.length ? usable : ["8.8.8.8", "1.1.1.1"];
  dns.setServers(next);
  console.log(`[dns] using servers: ${next.join(", ")}`);
}

mongoose.connection.on("connected", () => {
  console.log("[db] connected");
});
mongoose.connection.on("error", (err) => {
  console.error(`[db] error: ${err.message}`);
});

export async function connectDB(uri) {
  mongoose.set("strictQuery", true);
  fixDNSServers();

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
