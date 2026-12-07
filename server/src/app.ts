import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { ZodError } from "zod";
import { AppError, InvalidKeyError } from "@r2-manager/shared";
import type { HonoEnv } from "./types";
import type { AppConfig } from "./config";
import { createDb, type Database } from "./db/client";
import { R2S3Storage } from "./storage/r2-s3";
import type { Storage } from "./storage/storage";
import { correlationId } from "./middleware/correlation-id";
import { securityHeaders } from "./middleware/security-headers";
import { accessJwt } from "./middleware/access-jwt";
import { authGate } from "./middleware/auth-gate";
import { sameOriginMutations } from "./middleware/same-origin";

import me from "./routes/v1/me";
import buckets from "./routes/v1/buckets";
import objects from "./routes/v1/objects";
import folders from "./routes/v1/folders";
import uploads from "./routes/v1/uploads";
import metadata from "./routes/v1/metadata";
import shareRoutes from "./routes/v1/shares";
import settingsRoutes from "./routes/v1/settings";
import admin from "./routes/v1/admin";
import internal from "./routes/v1/internal";
import auth from "./routes/v1/auth";
import account from "./routes/v1/account";
import shareGateway from "./share-gateway/routes";
import { DemoStorage } from "./demo/storage";
import { afterResponseRunner, type WaitUntil } from "./services/after-response";
import {
  demoAuthRoutes,
  demoReadOnly,
  demoRoutes,
  demoVisitor,
  unavailableDatabase,
} from "./demo/routes";
import { demoAdminRoutes } from "./demo/admin";

export interface CreateAppOptions {
  config: AppConfig;
  db?: Database;
  storage?: Storage;
  /** R5.4: Vercel's waitUntil, so work queued with runAfterResponse finishes after the response. Node leaves it unset. */
  waitUntil?: WaitUntil;
}

export function createApp(opts: CreateAppOptions) {
  const app = new Hono<HonoEnv>();
  const demo = opts.config.demo;

  const db = opts.db ?? (demo ? unavailableDatabase() : createDb(opts.config.env));
  const storage =
    opts.storage ??
    (demo
      ? new DemoStorage()
      : new R2S3Storage({
          accountId: opts.config.env.R2_ACCOUNT_ID,
          accessKeyId: opts.config.env.R2_ACCESS_KEY_ID,
          secretAccessKey: opts.config.env.R2_SECRET_ACCESS_KEY,
          endpoint: opts.config.r2Endpoint,
        }));

  app.use("*", correlationId());
  app.use("*", async (c, next) => {
    c.set("config", opts.config);
    c.set("db", db);
    c.set("storage", storage);
    c.set("runAfterResponse", afterResponseRunner(c.get("correlationId"), opts.waitUntil));
    await next();
  });
  app.use("*", securityHeaders(opts.config.env.NODE_ENV === "production"));
  app.use(
    "/api/*",
    cors({
      origin: opts.config.env.APP_BASE_URL,
      credentials: true,
    }),
  );
  // Public sign-in and account recovery only accept small JSON payloads.
  app.use(
    "/api/v1/auth/*",
    bodyLimit({
      maxSize: 16 * 1024,
      onError: () => {
        throw new AppError("PAYLOAD_TOO_LARGE", "Authentication request exceeds 16 KiB");
      },
    }),
  );

  if (demo) {
    // DEMO_MODE (server/src/demo/): one shared demo account, sample files, no database and no writes. Only the
    // demo sign-in, the read-only file routes and a sample admin area are mounted; there is no setup, share
    // gateway or cron.
    app.use("/api/*", demoReadOnly());
    app.route("/api/v1/auth", demoAuthRoutes);
    const api = new Hono<HonoEnv>();
    api.use("*", demoVisitor());
    api.route("/", demoRoutes);
    api.route("/admin", demoAdminRoutes);
    api.route("/buckets", buckets);
    api.route("/objects", objects);
    api.route("/metadata", metadata);
    app.route("/api/v1", api);
  } else {
    // Share gateway (SHARE-02, AUTH-05): its own auth chain, no management login.
    app.route("/s", shareGateway);

    // Internal routes (cron trigger): secret protected, not session auth.
    app.route("/api/v1/internal", internal);

    // Session cookies authenticate the API, so refuse mutations another site starts (CSRF).
    app.use("/api/*", sameOriginMutations());

    // Sign-in, first-run setup and password reset: reachable before there's a session.
    app.route("/api/v1/auth", auth);

    // Everything else under /api/v1 requires management authentication.
    const api = new Hono<HonoEnv>();
    api.use("*", accessJwt());
    api.use("*", authGate());
    api.route("/me", me);
    api.route("/account", account);
    api.route("/buckets", buckets);
    api.route("/objects", objects);
    api.route("/folders", folders);
    api.route("/uploads", uploads);
    api.route("/metadata", metadata);
    api.route("/shares", shareRoutes);
    api.route("/settings", settingsRoutes);
    api.route("/admin", admin);
    app.route("/api/v1", api);
  }

  app.onError((err, c) => {
    const correlationIdValue = c.get("correlationId") ?? "unknown";

    if (err instanceof AppError) {
      return c.json(err.toBody(correlationIdValue), err.status as any);
    }
    if (err instanceof ZodError) {
      const appErr = new AppError("VALIDATION_ERROR", "Invalid request", err.flatten());
      return c.json(appErr.toBody(correlationIdValue), 400);
    }
    // Services normalize user-supplied keys with shared/keys.ts. Its messages ("Key must not contain '..'") are safe
    // to show and tell the user what to fix, so return them as a 400 instead of a generic 500.
    if (err instanceof InvalidKeyError) {
      const appErr = new AppError("VALIDATION_ERROR", err.message);
      return c.json(appErr.toBody(correlationIdValue), 400);
    }
    if (err instanceof HTTPException) {
      const appErr = new AppError(
        err.status === 401
          ? "UNAUTHENTICATED"
          : err.status === 403
            ? "UNAUTHORIZED"
            : "INTERNAL_ERROR",
        err.message,
      );
      return c.json(appErr.toBody(correlationIdValue), err.status);
    }

    console.error(`[${correlationIdValue}]`, err);
    const appErr = new AppError("INTERNAL_ERROR", "Something went wrong");
    return c.json(appErr.toBody(correlationIdValue), 500);
  });

  return app;
}

export type AppType = ReturnType<typeof createApp>;
