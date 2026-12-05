import { MongoClient, MongoServerError } from "mongodb";
import type { Payment, PaymentStore } from "./service";

let connection: Promise<MongoClient> | undefined;

export function mongoPaymentStore(uri: string, database: string): PaymentStore {
  async function collection() {
    if (!connection) {
      const client = new MongoClient(uri, { maxPoolSize: 5, serverSelectionTimeoutMS: 5000 });
      connection = client.connect().catch(async (error) => {
        connection = undefined;
        await client.close().catch(() => {});
        throw error;
      });
    }
    const client = await connection;
    return client.db(database).collection<Payment>("website_payments");
  }

  return {
    async create(record) {
      const payments = await collection();
      try {
        await payments.insertOne(record);
        return true;
      } catch (error) {
        if (error instanceof MongoServerError && error.code === 11000) return false;
        throw error;
      }
    },
    async find(reference) {
      return (await collection()).findOne({ _id: reference });
    },
    async claimRetry(reference, now, retryAt) {
      const result = await (await collection()).updateOne(
        { _id: reference, status: "pending", checkoutUrl: { $exists: false }, initializationRetryAt: { $lte: now } },
        { $set: { initializationRetryAt: retryAt } },
      );
      return result.modifiedCount === 1;
    },
    async saveCheckoutUrl(reference, checkoutUrl) {
      await (await collection()).updateOne({ _id: reference, status: "pending" }, { $set: { checkoutUrl } });
    },
    async updateStatus(reference, status) {
      const payments = await collection();
      const updated = await payments.findOneAndUpdate(
        { _id: reference, status: { $ne: "paid" } },
        { $set: status === "paid" ? { status, paidAt: new Date() } : { status }, $unset: { checkoutUrl: "" } },
        { returnDocument: "after" },
      );
      return updated ?? payments.findOne({ _id: reference });
    },
  };
}
