import jwt from "jsonwebtoken";

import User from "../models/User.model.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const isProduction = process.env.NODE_ENV === "production";

const tokenOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: isProduction ? "none" : "lax",
  maxAge: 1 * 24 * 60 * 60 * 1000,
};

const getJwtSecret = () => {
  if (!process.env.JWT_SECRET) {
    throw new ApiError(500, "JWT secret is not configured");
  }

  return process.env.JWT_SECRET;
};

const createUserToken = (user) =>
  jwt.sign(
    {
      userId: user._id.toString(),
      role: user.role,
    },
    getJwtSecret(),
    {
      expiresIn: "1d",
    },
  );

// The API contract wants token and user at the top level, not under data
const sendAuthResponse = (res, statusCode, user) => {
  const token = createUserToken(user);

  res.cookie("token", token, tokenOptions);

  return res.status(statusCode).json({ token, user });
};

const signupUser = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body ?? {};

  if (
    typeof name !== "string" ||
    typeof email !== "string" ||
    typeof password !== "string" ||
    !name.trim() ||
    !email.trim() ||
    !password
  ) {
    throw new ApiError(400, "Name, email and password are required");
  }

  let user;
  try {
    // Only these fields are taken, so a client cannot choose its role
    user = await User.create({ name, email, password });
  } catch (error) {
    if (error.code === 11000) {
      throw new ApiError(409, "Email is already registered");
    }
    if (error.name === "ValidationError") {
      throw new ApiError(400, error.message);
    }
    throw error;
  }

  return sendAuthResponse(res, 201, user);
});

const loginUser = asyncHandler(async (req, res) => {
  const { email, password } = req.body ?? {};

  if (
    typeof email !== "string" ||
    typeof password !== "string" ||
    !email.trim() ||
    !password
  ) {
    throw new ApiError(400, "Email and password are required");
  }

  const user = await User.findOne({
    email: email.trim().toLowerCase(),
  }).select("+password");

  if (!user || !(await user.comparePassword(password))) {
    throw new ApiError(401, "Invalid email or password");
  }

  return sendAuthResponse(res, 200, user);
});

const logoutUser = asyncHandler(async (_req, res) => {
  res.clearCookie("token", tokenOptions);

  return res
    .status(200)
    .json(new ApiResponse(200, null, "User logged out successfully"));
});

const getCurrentUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.userId);

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  return res
    .status(200)
    .json(new ApiResponse(200, { user }, "User fetched successfully"));
});

export { getCurrentUser, loginUser, logoutUser, signupUser };
