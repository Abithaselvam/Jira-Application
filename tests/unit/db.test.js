import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const connect = vi.fn();
  const close = vi.fn();
  const MongoClient = vi.fn(function () {
    return { connect, close };
  });
  return { connect, close, MongoClient };
});

vi.mock("mongodb", () => ({ MongoClient: mocks.MongoClient }));

describe("getMongoClient", () => {
  beforeEach(() => {
    vi.resetModules();
    mocks.MongoClient.mockClear();
    mocks.connect.mockReset();
    mocks.close.mockReset();
    mocks.close.mockResolvedValue(undefined);
    process.env.MONGODB_URI = "mongodb://example.invalid";
  });

  afterEach(() => {
    delete process.env.MONGODB_URI;
  });

  it("retries after a failed connection instead of caching the rejection", async () => {
    const failure = new Error("server selection timed out");
    failure.name = "MongoServerSelectionError";
    mocks.connect.mockRejectedValueOnce(failure);
    mocks.connect.mockResolvedValueOnce({});

    const { getMongoClient } = await import("@/lib/db");

    await expect(getMongoClient()).rejects.toThrow("server selection timed out");
    await expect(getMongoClient()).resolves.toBeTruthy();

    expect(mocks.MongoClient).toHaveBeenCalledTimes(2);
    expect(mocks.connect).toHaveBeenCalledTimes(2);
    expect(mocks.close).toHaveBeenCalledTimes(1);
  });
});
