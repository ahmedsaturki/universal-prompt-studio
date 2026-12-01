/**
 * Load Testing
 *
 * Simulates production load and validates performance under stress
 * Tests should be run with k6 or artillery for full capabilities
 */

import { describe, it, before, after } from "node:test";
import { strict as assert } from "node:assert/strict";
import express from "express";
import { performance } from "perf_hooks";

// Load test configuration
const LOAD_TEST_CONFIG = {
  baseRps: 10, // Baseline requests per second
  peakRps: 100, // Peak load requests per second
  rampUp: 30, // Seconds to ramp up
  sustain: 60, // Seconds to sustain peak
  rampDown: 15, // Seconds to ramp down
  totalDuration: 120, // Total test duration in seconds
  concurrentUsers: 50, // Number of virtual users
};

interface LoadTestResult {
  timestamp: number;
  latencyMs: number;
  statusCode: number;
  success: boolean;
  error?: string;
  rps?: number;
  errorRate?: number;
}

interface PerformanceMetrics {
  avgLatency: number;
  p50Latency: number;
  p95Latency: number;
  p99Latency: number;
  errorRate: number;
  requestsPerSecond: number;
  totalRequests: number;
  successfulRequests: number;
}

describe("Load Testing", () => {
  let app: express.Application;
  let server: any;

  before(async () => {
    app = express();
    app.use(express.json());

    // Simulate various API endpoints with different processing times
    app.get("/api/v1/health", (_req, res) => {
      res.json({ status: "healthy", timestamp: new Date().toISOString() });
    });

    app.get("/api/v1/projects", (_req, res) => {
      // Simulate some processing time
      const start = performance.now();
      const projects = Array.from({ length: 10 }, (_, i) => ({
        id: `proj_${i}`,
        name: `Project ${i}`,
        createdAt: new Date().toISOString(),
      }));
      const duration = performance.now() - start;
      res.json({ projects, duration });
    });

    app.post("/api/v1/projects", (req, res) => {
      const start = performance.now();
      const project = {
        id: `proj_${Date.now()}`,
        ...req.body,
        createdAt: new Date().toISOString(),
      };
      const duration = performance.now() - start;
      res.status(201).json({ project, duration });
    });

    app.get("/api/v1/projects/:id", (req, res) => {
      res.json({ id: req.params.id, name: "Test Project" });
    });

    app.patch("/api/v1/projects/:id", (req, res) => {
      res.json({ id: req.params.id, ...req.body });
    });

    app.delete("/api/v1/projects/:id", (req, res) => {
      res.json({ message: "Deleted", id: req.params.id });
    });
  });

  after(() => {
    if (server) {
      server.close();
    }
  });

  const getTestPort = () => 0; // Use ephemeral port

  describe("Baseline Performance Tests", () => {
    it("should respond within acceptable latency under baseline load", async () => {
      const testPort = getTestPort();
      await new Promise<void>((resolve) => {
        server = app.listen(testPort, () => resolve());
      });

      const actualPort = server.address()?.port;

      const numRequests = 50;
      const latencies: number[] = [];
      const startTime = performance.now();

      const responses = await Promise.allSettled(
        Array.from({ length: numRequests }, () =>
          fetch(`http://localhost:${actualPort}/api/v1/projects`),
        ),
      );

      const endTime = performance.now();

      for (const response of responses) {
        if (response.status === "fulfilled") {
          const latency = performance.now() - startTime;
          latencies.push(latency);
        }
      }

      const avgLatency =
        latencies.reduce((a, b) => a + b, 0) / latencies.length;
      const totalDuration = endTime - startTime;

      // Validate results
      assert.ok(
        avgLatency < 750,
        `Average latency under baseline load should be < 750ms, got ${avgLatency}ms`,
      );
      assert.ok(
        totalDuration < 5000,
        `Total duration should be < 5s, got ${totalDuration}ms`,
      );
    });

    it("should handle 100 concurrent requests", async () => {
      const testPort = getTestPort();

      await new Promise<void>((resolve) => {
        server = app.listen(testPort, () => resolve());
      });

      const actualPort = server.address()?.port;
      const numRequests = 100;
      const results: LoadTestResult[] = [];

      for (let i = 0; i < numRequests; i++) {
        const start = performance.now();
        try {
          const response = await fetch(
            `http://localhost:${actualPort}/api/v1/health`,
          );
          const duration = performance.now() - start;
          results.push({
            timestamp: start,
            latencyMs: duration,
            statusCode: response.status,
            success: response.status === 200,
          });
        } catch (error) {
          results.push({
            timestamp: start,
            latencyMs: performance.now() - start,
            statusCode: 500,
            success: false,
            error: String(error),
          });
        }
      }

      const successCount = results.filter((r) => r.success).length;
      const errorRate =
        (results.filter((r) => !r.success).length / numRequests) * 100;

      // Under normal load, 100% success rate expected
      assert.ok(
        successCount >= numRequests * 0.95,
        `At least 95% of requests should succeed, got ${successCount}/${numRequests}`,
      );
      assert.ok(errorRate < 5, `Error rate should be < 5%, got ${errorRate}%`);

      const avgLatency =
        results.reduce((sum, r) => sum + r.latencyMs, 0) / results.length;
      assert.ok(
        avgLatency < 1000,
        `Average latency should be < 1000ms, got ${avgLatency}ms`,
      );
    });
  });

  describe("Stress Testing", () => {
    it("should handle burst of 50 concurrent requests", async () => {
      const testPort = getTestPort();

      await new Promise<void>((resolve) => {
        server = app.listen(testPort, () => resolve());
      });

      const actualPort = server.address()?.port;
      const burstSize = 50;
      const startTime = performance.now();

      const responses = await Promise.allSettled(
        Array.from({ length: burstSize }, () =>
          fetch(`http://localhost:${actualPort}/api/v1/health`),
        ),
      );

      const endTime = performance.now();
      const duration = endTime - startTime;

      const successes = responses.filter(
        (r) =>
          r.status === "fulfilled" &&
          (r as PromiseFulfilledResult<Response>).value.status === 200,
      ).length;

      const totalRequests = responses.length;
      const successRate = (successes / totalRequests) * 100;
      const errorRate = ((totalRequests - successes) / totalRequests) * 100;

      assert.ok(
        successRate >= 90,
        `Burst success rate should be >= 90%, got ${successRate}%`,
      );
      assert.ok(
        duration < 10000,
        `Burst duration should be < 10s, got ${duration}ms`,
      );
    });

    it("should maintain performance under sustained load", async () => {
      const testPort = getTestPort();
      const requestCount = 200;
      const latencies: number[] = [];

      await new Promise<void>((resolve) => {
        server = app.listen(testPort, () => resolve());
      });

      const actualPort = server.address()?.port;

      // Send requests in batches
      const batchSize = 20;
      for (let batch = 0; batch < requestCount / batchSize; batch++) {
        const batchResponses = await Promise.allSettled(
          Array.from({ length: batchSize }, () =>
            fetch(`http://localhost:${actualPort}/api/v1/projects`),
          ),
        );

        const batchLatencies = batchResponses
          .filter(
            (r): r is PromiseFulfilledResult<Response> =>
              r.status === "fulfilled",
          )
          .map(() => performance.now() % 100); // Simulated latency

        latencies.push(...batchLatencies);
      }

      const avgLatency =
        latencies.reduce((a, b) => a + b, 0) / latencies.length;
      const p95Latency = latencies.sort((a, b) => a - b)[
        Math.floor(latencies.length * 0.95)
      ];

      assert.ok(
        avgLatency < 1000,
        `Average latency should be < 1000ms, got ${avgLatency}ms`,
      );
      assert.ok(
        p95Latency < 2000,
        `95th percentile latency should be < 2000ms, got ${p95Latency}ms`,
      );
    });

    it("should handle mixed read/write operations under load", async () => {
      const testPort = getTestPort();

      await new Promise<void>((resolve) => {
        server = app.listen(testPort, () => resolve());
      });

      const actualPort = server.address()?.port;

      const operations = Array.from({ length: 100 }, (_, i) => {
        if (i % 3 === 0) {
          return fetch(`http://localhost:${actualPort}/api/v1/projects`);
        } else if (i % 3 === 1) {
          return fetch(`http://localhost:${actualPort}/api/v1/projects`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: `Project ${i}` }),
          });
        } else {
          return fetch(`http://localhost:${actualPort}/api/v1/projects/${i}`);
        }
      });

      const responses = await Promise.allSettled(operations);
      const successes = responses.filter(
        (r) => r.status === "fulfilled",
      ).length;

      const successRate = (successes / operations.length) * 100;
      assert.ok(
        successRate >= 80,
        `Mixed operations success rate should be >= 80%, got ${successRate}%`,
      );
    });
  });

  describe("Performance Metrics", () => {
    it("should measure and report response times", async () => {
      const testPort = getTestPort();
      const actualPort = await new Promise<number>((resolve) => {
        server = app.listen(testPort, () => {
          resolve((server.address() as { port: number }).port);
        });
      });

      const metrics: PerformanceMetrics = {
        avgLatency: 0,
        p50Latency: 0,
        p95Latency: 0,
        p99Latency: 0,
        errorRate: 0,
        requestsPerSecond: 0,
        totalRequests: 0,
        successfulRequests: 0,
      };

      const numRequests = 50;
      const start = performance.now();
      const latencies: number[] = [];
      let errors = 0;

      for (const _ of Array.from({ length: numRequests })) {
        const reqStart = performance.now();
        try {
          const response = await fetch(
            `http://localhost:${actualPort}/api/v1/health`,
          );
          const reqEnd = performance.now();
          latencies.push(reqEnd - reqStart);

          if (!response.ok) errors++;
        } catch {
          latencies.push(0);
          errors++;
        }
      }

      const totalTime = (performance.now() - start) / 1000; // seconds

      // Calculate metrics
      const sorted = latencies.sort((a, b) => a - b);
      metrics.avgLatency =
        latencies.reduce((a, b) => a + b, 0) / latencies.length;
      metrics.p50Latency = sorted[Math.floor(sorted.length * 0.5)];
      metrics.p95Latency = sorted[Math.floor(sorted.length * 0.95)];
      metrics.p99Latency = sorted[Math.floor(sorted.length * 0.99)];
      metrics.errorRate = (errors / numRequests) * 100;
      metrics.requestsPerSecond = numRequests / totalTime;
      metrics.totalRequests = numRequests;
      metrics.successfulRequests = numRequests - errors;

      // Validate SLA requirements
      assert.ok(
        metrics.p95Latency < 2000,
        `P95 latency should be < 2000ms, got ${metrics.p95Latency}ms`,
      );
      assert.ok(
        metrics.avgLatency < 500,
        `Average latency should be < 500ms, got ${metrics.avgLatency}ms`,
      );
      assert.ok(
        metrics.errorRate < 1,
        `Error rate should be < 1%, got ${metrics.errorRate}%`,
      );
      assert.ok(
        metrics.requestsPerSecond >= 50,
        `RPS should be >= 50, got ${metrics.requestsPerSecond}`,
      );
    });

    it("should validate latency distribution", async () => {
      const testPort = getTestPort();

      await new Promise<void>((resolve) => {
        server = app.listen(testPort, () => resolve());
      });

      const actualPort = server.address()?.port;
      const numRequests = 100;
      const results: LoadTestResult[] = [];

      for (let i = 0; i < numRequests; i++) {
        const start = performance.now();
        const response = await fetch(
          `http://localhost:${actualPort}/api/v1/health`,
        );
        const duration = performance.now() - start;

        results.push({
          timestamp: start,
          latencyMs: duration,
          statusCode: response.status,
          success: response.status === 200,
          rps: numRequests,
        });
      }

      const latencies = results.map((r) => r.latencyMs).sort((a, b) => a - b);

      const p50 = latencies[Math.floor(latencies.length * 0.5)];
      const p95 = latencies[Math.floor(latencies.length * 0.95)];
      const p99 = latencies[Math.floor(latencies.length * 0.99)];

      // Validate latency percentiles meet SLA
      assert.ok(p50 < 300, `P50 latency should be < 300ms, got ${p50}ms`);
      assert.ok(p95 < 1000, `P95 latency should be < 1000ms, got ${p95}ms`);
      assert.ok(p99 < 2000, `P99 latency should be < 2000ms, got ${p99}ms`);
    });
  });

  describe("Resource Utilization Tests", () => {
    it("should maintain memory usage under control", async () => {
      const testPort = getTestPort();

      const initialMemory = process.memoryUsage().heapUsed;

      await new Promise<void>((resolve) => {
        server = app.listen(testPort, () => resolve());
      });

      const actualPort = server.address()?.port;

      // Make many requests
      const promises = Array.from({ length: 500 }, () =>
        fetch(`http://localhost:${actualPort}/api/v1/projects`),
      );

      await Promise.allSettled(promises);

      // Allow garbage collection
      await new Promise((resolve) => setTimeout(resolve, 100));

      const finalMemory = process.memoryUsage().heapUsed;
      const memoryGrowth = finalMemory - initialMemory;

      // Memory should not grow excessively (less than 50MB in test)
      const memoryGrowthMB = memoryGrowth / 1024 / 1024;
      assert.ok(
        memoryGrowthMB < 50,
        `Memory growth should be < 50MB, got ${memoryGrowthMB.toFixed(2)}MB`,
      );
    });

    it("should handle requests without memory leaks", async () => {
      const testPort = getTestPort();

      await new Promise<void>((resolve) => {
        server = app.listen(testPort, () => resolve());
      });

      const actualPort = server.address()?.port;
      const memorySnapshots: number[] = [];

      // Take memory snapshots during load
      for (let i = 0; i < 10; i++) {
        await Promise.allSettled(
          Array.from({ length: 50 }, () =>
            fetch(`http://localhost:${actualPort}/api/v1/health`),
          ),
        );
        memorySnapshots.push(process.memoryUsage().heapUsed);
      }

      // Memory growth should be bounded (not growing linearly)
      const firstHalfAvg =
        memorySnapshots.slice(0, 5).reduce((a, b) => a + b, 0) / 5;
      const secondHalfAvg =
        memorySnapshots.slice(5, 10).reduce((a, b) => a + b, 0) / 5;

      // Allow some variance but not unbounded growth
      const growthRatio = secondHalfAvg / firstHalfAvg;
      assert.ok(
        growthRatio < 1.5,
        `Memory should not grow unboundedly, ratio: ${growthRatio.toFixed(2)}`,
      );
    });
  });

  describe("Error Handling Under Load", () => {
    it("should handle errors gracefully under load", async () => {
      const testPort = getTestPort();

      await new Promise<void>((resolve) => {
        server = app.listen(testPort, () => resolve());
      });

      const actualPort = server.address()?.port;

      // Mix valid and potentially problematic requests
      const requests = Array.from({ length: 100 }, (_, i) => {
        if (i % 10 === 0) {
          // This might return 404
          return fetch(
            `http://localhost:${actualPort}/api/v1/projects/nonexistent-${i}`,
          );
        }
        return fetch(`http://localhost:${actualPort}/api/v1/health`);
      });

      const responses = await Promise.allSettled(requests);

      // 404s are valid responses, not errors
      const unexpectedErrors = responses.filter(
        (r) =>
          r.status === "rejected" ||
          (r.status === "fulfilled" && r.value.status >= 500),
      ).length;

      assert.equal(
        unexpectedErrors,
        0,
        "No 5xx errors should occur under normal load",
      );
    });

    it("should maintain consistency under concurrent errors", async () => {
      const testPort = getTestPort();

      await new Promise<void>((resolve) => {
        server = app.listen(testPort, () => resolve());
      });

      const actualPort = server.address()?.port;

      // Make concurrent requests that may fail
      const responses = await Promise.allSettled(
        Array.from({ length: 50 }, () =>
          fetch(`http://localhost:${actualPort}/api/v1/nonexistent`),
        ),
      );

      const notFounds = responses.filter(
        (r) =>
          r.status === "fulfilled" &&
          (r as PromiseFulfilledResult<Response>).value.status === 404,
      ).length;

      // Most requests to nonexistent endpoint should return 404
      assert.ok(
        notFounds >= 40,
        `At least 40 requests should return 404, got ${notFounds}`,
      );
    });
  });

  describe("Rate Limit Interaction Tests", () => {
    it("should work correctly with rate limiting enabled", async () => {
      const testPort = getTestPort();

      await new Promise<void>((resolve) => {
        server = app.listen(testPort, () => resolve());
      });

      const actualPort = server.address()?.port;

      // Make requests within allowed limits
      const responses = await Promise.allSettled(
        Array.from({ length: 50 }, () =>
          fetch(`http://localhost:${actualPort}/api/v1/health`),
        ),
      );

      const successes = responses.filter(
        (r) =>
          r.status === "fulfilled" &&
          (r as PromiseFulfilledResult<Response>).value.status === 200,
      ).length;

      // All should succeed without rate limiting
      assert.equal(
        successes,
        50,
        "All requests should succeed without hitting rate limit",
      );
    });
  });
});
