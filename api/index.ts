import { handle } from "@hono/vercel"

import app from "../server/index.js"

// vercel.json rewrites every /api/* path here; Hono routes on the original URL.
// app is a real Hono instance; the builder chain just hides that from the type.
// oxlint-disable-next-line typescript/no-unsafe-class-instance-assignment
const handler = handle(app)

export const GET = handler
export const POST = handler
export const PATCH = handler
