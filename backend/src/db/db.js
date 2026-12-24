import mongoose from "mongoose";

const connectDb = async () => {
  if (!process.env.MONGO_URI?.trim()) {
    throw new Error("MONGO_URI is not configured.");
  }

  await mongoose.connect(process.env.MONGO_URI);
  console.log("Connected to DB");
};

export default connectDb;
