import { DurableObject } from "cloudflare:workers";
import { handleAsNodeRequest } from "cloudflare:node";

const PORT = 3000;

// The whole Express app runs inside one named Durable Object so its Mongoose
// connection and the Node.js HTTP server stay alive between requests. A
// regular Worker cannot reuse a TCP connection across requests.
export class BookHeavenApi extends DurableObject {
  boot() {
    // Node-style modules read configuration from process.env at import time,
    // so copy the Worker's vars and secrets before importing the app.
    for (const [key, value] of Object.entries(this.env)) {
      if (typeof value === "string") {
        process.env[key] ??= value;
      }
    }

    this.ready ??= (async () => {
      const [{ default: app }, { default: connectToDatabase }] = await Promise.all([
        import("./app.js"),
        import("./config/db.js"),
      ]);

      await connectToDatabase();
      app.listen(PORT);
    })().catch((error) => {
      // Let the next request retry the boot (for example after a transient
      // MongoDB outage) instead of caching the failure forever.
      this.ready = undefined;
      throw error;
    });

    return this.ready;
  }

  async fetch(request) {
    await this.boot();
    return handleAsNodeRequest(PORT, request);
  }
}

export default {
  fetch(request, env) {
    const stub = env.API_SERVER.get(env.API_SERVER.idFromName("api"), {
      ...(env.LOCATION_HINT ? { locationHint: env.LOCATION_HINT } : {}),
    });

    return stub.fetch(request);
  },
};
