import express from "express";
import cors from "cors";
import helmet from "helmet";
import mongoose from "mongoose";
import { clerkMiddleware } from "@clerk/express";
import openapiDocument from "./docs/openapi.json" with { type: "json" };

import bookRouter from "./routes/book.router.js";
import reviewRouter from "./routes/review.router.js";
import favoriteRouter from "./routes/favorites.router.js";
import profileRouter from "./routes/profile.router.js";
import searchRouter from "./routes/search.router.js";
import adminRouter from "./routes/admin.router.js";
import errorMiddleware from "./middleware/error.middleware.js";
import notFoundMiddleware from "./middleware/notFound.middleware.js";
import { corsOrigins } from "./config/env.js";

const startedAt = Date.now();
const swaggerUiVersion = "5.36.0";
const swaggerUiCdn = `https://cdn.jsdelivr.net/npm/swagger-ui-dist@${swaggerUiVersion}`;

// Swagger UI is loaded from a pinned CDN bundle because Workers has no
// filesystem to serve swagger-ui-dist assets from. CSP is disabled in Helmet
// below, so the external script and stylesheet are allowed.
const swaggerUiHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>The Book Heaven API</title>
  <link rel="stylesheet" href="${swaggerUiCdn}/swagger-ui.css" />
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="${swaggerUiCdn}/swagger-ui-bundle.js" crossorigin></script>
  <script>
    window.ui = SwaggerUIBundle({
      url: "/api/docs.json",
      dom_id: "#swagger-ui",
      deepLinking: true,
      persistAuthorization: true
    });
  </script>
</body>
</html>`;

const databaseState = () =>
  ["disconnected", "connected", "connecting", "disconnecting"][
    mongoose.connection.readyState
  ] ?? "unknown";

const corsOptions = corsOrigins.length
  ? {
      origin: corsOrigins,
      methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
      maxAge: 86400,
    }
  : undefined;

export const createApp = ({ withClerk = true, authMiddleware } = {}) => {
  const app = express();

  app.disable("x-powered-by");
  // CSP is disabled because Swagger UI serves inline bootstrap scripts. The
  // remaining Helmet headers (nosniff, frame denial, HSTS, etc.) still apply.
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(cors(corsOptions));
  app.use(express.json({ limit: "1mb" }));

  // Operational and documentation endpoints stay outside Clerk's auth
  // middleware so health checks and API docs work without a session.
  app.get("/health", (req, res) => {
    res.status(200).json({
      success: true,
      status: "ok",
      database: databaseState(),
      uptime: Math.round((Date.now() - startedAt) / 1000),
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/", (req, res) => {
    res.status(200).json({
      name: "The Book Heaven API",
      version: "1.0.0",
      docs: "/api/docs",
      health: "/health",
    });
  });

  app.get(["/api/docs", "/api/docs/"], (req, res) => {
    res.type("html").send(swaggerUiHtml);
  });
  app.get("/api/docs.json", (req, res) => res.json(openapiDocument));

  if (withClerk) {
    app.use(clerkMiddleware());
  }

  // Tests inject a deterministic auth middleware here; production always uses
  // Clerk above.
  if (authMiddleware) {
    app.use(authMiddleware);
  }

  app.use("/api", searchRouter);
  app.use("/api", bookRouter);
  app.use("/api", reviewRouter);
  app.use("/api", favoriteRouter);
  app.use("/api/users", profileRouter);
  app.use("/api", adminRouter);

  app.use(notFoundMiddleware);
  app.use(errorMiddleware);

  return app;
};

const app = createApp();

export default app;
