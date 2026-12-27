import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 50,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    },
    password: {
      type: String,
      required: true,
      minlength: 8,
      // bcrypt ignores input past 72 bytes
      maxlength: 72,
      select: false,
    },
    role: {
      type: String,
      enum: ["fan", "admin"],
      default: "fan",
    },
  },
  {
    timestamps: true,
    toJSON: {
      // select: false does not cover documents returned by create() or save()
      transform: (_doc, ret) => {
        delete ret.password;
        return ret;
      },
    },
  },
);

// Runs after validation, so the length rules above apply to the plaintext
userSchema.pre("save", async function () {
  if (!this.isModified("password")) return;
  this.password = await bcrypt.hash(this.password, 10);
});

// Compare entered password with the stored hash
userSchema.methods.comparePassword = async function (password) {
  return await bcrypt.compare(password, this.password);
};

const User = mongoose.model("User", userSchema);

export default User;
