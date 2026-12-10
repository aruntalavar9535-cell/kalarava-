import mongoose from "mongoose";

const isPlaceholderUri = (uri) => {
  if (!uri) return true;
  return /YOUR_CLUSTER|your_cluster|<.*>|\.\.\./.test(uri);
};

export const connectDB = async () => {
  const uri = process.env.MONGODB_URI?.trim();

  if (!uri || isPlaceholderUri(uri)) {
    throw new Error(
      "MONGODB_URI is missing or using a placeholder in backend/.env"
    );
  }

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  console.log(`MongoDB connected: ${mongoose.connection.name}`);
  return mongoose.connection;
};

/**
 * Runs a callback inside a MongoDB transaction when supported (Atlas / replica set),
 * and falls back cleanly on standalone MongoDB servers without replica sets.
 */
export const withOptionalTransaction = async (fn) => {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return { result, usedTransaction: true };
  } catch (err) {
    const msg = err?.message || "";
    const isStandaloneError =
      err?.code === 20 ||
      err?.codeName === "IllegalOperation" ||
      msg.includes("Transaction numbers are only allowed on a replica set");

    if (!isStandaloneError) {
      throw err;
    }

    const result = await fn(null);
    return { result, usedTransaction: false };
  } finally {
    await session.endSession();
  }
};
