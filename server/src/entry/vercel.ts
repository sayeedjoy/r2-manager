import { handle } from "hono/vercel";
import { waitUntil } from "@vercel/functions";
import { createApp } from "../app";
import { loadConfig } from "../config";

export const config = { runtime: "nodejs" };

// R5.4: keeps the function alive until email queued with runAfterResponse has been sent.
const app = createApp({ config: loadConfig(), waitUntil });

export const GET = handle(app);
export const POST = handle(app);
export const PUT = handle(app);
export const DELETE = handle(app);
export const PATCH = handle(app);
