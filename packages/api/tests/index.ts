/**
 * API Test Suite Runner
 *
 * Comprehensive test suite for Prompt Studio v1 API endpoints:
 * - Health check endpoint
 * - Compile endpoint (including SSE streaming)
 * - Test runs endpoints
 * - Projects endpoints
 * - Library endpoints
 * - Style profiles endpoints
 * - Servers/exports endpoints
 * - Refine endpoint with feedback field
 *
 * This file serves as the main entry point for running all tests.
 *
 * Usage:
 *   npm run test
 *   node --experimental-strip-types --test packages/api/tests/index.ts
 *
 * @author API Tester Agent
 */

// Re-export all test modules for centralized test execution
export * from "./contract/health.test.ts";
export * from "./integration/integration.test.ts";
export * from "./integration/sse-streaming.test.ts";
export * from "./integration/rate-limiting.test.ts";
export * from "./integration/concurrency.test.ts";
export * from "./security/input-validation.test.ts";
export * from "./contract/rfc-9457-compliance.test.ts";
export * from "./load/load-testing.test.ts";
export * from "./endpoint-tests/compile-endpoint.test.ts";
export * from "./endpoint-tests/sse-compile-stream.test.ts";
export * from "./endpoint-tests/test-runs-endpoints.test.ts";
export * from "./endpoint-tests/projects-endpoint.test.ts";
export * from "./endpoint-tests/library-endpoint.test.ts";
export * from "./endpoint-tests/style-profiles-endpoint.test.ts";
export * from "./endpoint-tests/servers-endpoint.test.ts";
export * from "./endpoint-tests/exports-endpoint.test.ts";
export * from "./endpoint-tests/refine-request-feedback.test.ts";
export * from "./endpoint-tests/request-id-propagation.test.ts";

/**
 * Test configuration summary
 *
 * API Version: 1.0.0
 * Base Path: /v1
 * Rate Limit: 100 requests/minute, burst: 20 requests/second
 * Auth: Bearer token or X-API-Key (must start with 'sk_' and be >20 chars)
 *
 * All endpoints return requestId in response body and X-Request-ID header
 */
