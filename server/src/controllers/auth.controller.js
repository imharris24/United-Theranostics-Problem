import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { changePassword, login } from "../services/auth.service.js";
import { sendData } from "../utils/response.js";

const COOKIE_NAME = "token";
const COOKIE_PATH = "/api";

function authCookieOptions(maxAge) {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: env.isProduction,
    path: COOKIE_PATH,
    ...(maxAge !== undefined ? { maxAge } : {}),
  };
}

function setAuthCookie(res, token) {
  const claims = jwt.decode(token);
  const maxAge = claims?.exp ? claims.exp * 1000 - Date.now() : undefined;
  res.cookie(COOKIE_NAME, token, authCookieOptions(maxAge));
}

function clearAuthCookie(res) {
  res.clearCookie(COOKIE_NAME, authCookieOptions());
}

export async function loginHandler(req, res, next) {
  try {
    const { email, password } = req.body;
    const { token, user } = await login({ email, password, ip: req.ip });

    setAuthCookie(res, token);
    sendData(res, { user });
  } catch (err) {
    next(err);
  }
}

export function logoutHandler(_req, res) {
  clearAuthCookie(res);
  sendData(res, { loggedOut: true });
}

export function meHandler(req, res) {
  sendData(res, {
    user: {
      id: req.user.id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role,
    },
  });
}

export async function changePasswordHandler(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body;

    await changePassword({
      userId: req.user.id,
      currentPassword,
      newPassword,
    });

    sendData(res, { changed: true });
  } catch (err) {
    next(err);
  }
}
