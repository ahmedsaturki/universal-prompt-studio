/**
 * Test App Helper
 *
 * Provides a standardized way to start the API test server on an ephemeral port (port 0)
 * and return the base URL for making requests. Handles cleanup automatically.
 */

import { createServer } from "http";
import { app } from "../../dist/server.js";

export interface TestApp {
  base: string;
  server: ReturnType<typeof createServer>;
  close(): Promise<void>;
}

/**
 * Start the test server on an ephemeral port.
 * Returns an object with the base URL and a close() function.
 */
export async function startTestApp(): Promise<TestApp> {
  const server = createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address();
  const port =
    typeof address === "object" && address !== null ? address.port : 0;
  const base = `http://127.0.0.1:${port}`;
  return {
    base,
    server,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections?.();
        server.close(() => resolve());
      }),
  };
}
