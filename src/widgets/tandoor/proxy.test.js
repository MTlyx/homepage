import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import createMockRes from "test-utils/create-mock-res";
import getServiceWidget from "utils/config/service-helpers";
import { httpProxy } from "utils/proxy/http";

import handler from "./proxy";

vi.mock("utils/config/service-helpers", () => ({ default: vi.fn() }));
vi.mock("utils/proxy/http", () => ({ httpProxy: vi.fn() }));

async function request(fields, overrides = {}) {
  getServiceWidget.mockResolvedValue({
    type: "tandoor",
    url: "https://example.test/recipes/",
    key: "test-key",
    timezone: "UTC",
    fields,
    ...overrides,
  });
  const res = createMockRes();
  await handler({ query: { group: "Home", service: "Tandoor", index: 0, query: '{"fields":["users"]}' } }, res);
  return res;
}

function reply(payload, status = 200) {
  httpProxy.mockResolvedValueOnce([status, "application/json", Buffer.from(JSON.stringify(payload))]);
}

const plan = (from, name, type = "Dinner") => ({ from_date: from, recipe_name: name, meal_type_name: type });
const params = (call) => httpProxy.mock.calls[call][0].searchParams;

describe("Tandoor summary", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-09T12:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  it("uses the current space, unchecked shopping items and Monday through Sunday, skipping suggestions on planned days", async () => {
    reply({ recipe_count: 12, user_count: 7, created_by: "private" });
    reply({ results: [{ checked: true }, { checked: false }] });
    reply({
      results: [
        plan("2026-03-08", "Previous"),
        plan("2026-03-09T19:00Z", "Pasta"),
        plan("2026-03-09T08:00Z", "Toast"),
        plan("2026-03-15", "Sunday"),
        plan("2026-03-16", "Next week"),
      ],
    });
    const res = await request();
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ recipes: 12, shoppingItems: 1, planned: 3, today: "Pasta" });
    expect(httpProxy.mock.calls.map(([url]) => url.pathname)).toEqual([
      "/recipes/api/space/current/",
      "/recipes/api/shopping-list-entry/",
      "/recipes/api/meal-plan/",
    ]);
    expect(httpProxy.mock.calls[0][1]).toMatchObject({ method: "GET", headers: { Authorization: "Bearer test-key" } });
  });

  it.each(
    [[{ recipe_count: 4, user_count: 2 }], { results: [{ recipe_count: 4, user_count: 2 }] }].map((payload) => [
      payload,
    ]),
  )("retains the original fields for legacy spaces %#", async (payload) => {
    reply({}, 404);
    reply({ count: 5 });
    reply(payload);
    expect((await request('["tandoor.users","recipes","keywords"]')).body).toEqual({
      users: 2,
      recipes: 4,
      keywords: 5,
    });
    expect(httpProxy).toHaveBeenCalledTimes(3);
  });

  it("honors the local date, translated meal types and custom titles", async () => {
    reply({
      results: [
        plan("2026-03-09T06:00Z", "Late dinner"),
        { ...plan("2026-03-09T10:00Z", "Eggs", "Petit déjeuner"), title: "Brunch" },
        plan("2026-03-09T21:00Z", "Soup", "Déjeuner"),
        plan("2026-03-10T09:00Z", "Salad"),
      ],
    });
    const res = await request(["breakfast", "lunch", "dinner", "tomorrow"], {
      timezone: "America/Los_Angeles",
      mealTypes: { breakfast: "Petit déjeuner", lunch: "déjeuner" },
    });
    expect(res.body).toEqual({ breakfast: "Brunch", lunch: "Soup", dinner: null, tomorrow: "Salad" });
    expect(httpProxy).toHaveBeenCalledTimes(1);
  });

  it("keeps an earlier meal today and shows the next upcoming meal separately", async () => {
    reply([plan("2026-03-10", "Tomorrow"), plan("2026-03-09", "Today")]);
    expect((await request(["nextMeal", "today"])).body).toEqual({ today: "Today", nextMeal: "Tomorrow" });
  });

  it("prefers cookable recipes using expiring food, excluding expired and undated entries", async () => {
    reply([]);
    reply([
      { expires: "2026-03-08", food: { id: 1 } },
      { expires: "2026-03-09", food: { id: 2, name: "Basil" } },
      { expires: "2026-03-16", food: { id: 3 } },
      { expires: "2026-03-17", food: { id: 4 } },
      { expires: null, food: { id: 5 } },
    ]);
    reply({ results: [{ name: "Pesto" }] });
    expect((await request(["today", "expiringSoon", "expired", "nextExpiry"])).body).toEqual({
      today: "Pesto",
      isSuggestion: true,
      expiringSoon: 2,
      expired: 1,
      nextExpiry: "Basil",
    });
    expect(params(2).getAll("foods_or_not")).toEqual(["1"]);
    expect(params(2).getAll("foods_or")).toEqual(["2", "3"]);
    expect(params(2).get("makenow")).toBe("true");
    expect(httpProxy).toHaveBeenCalledTimes(3);
  });

  it("tries other cookable recipes if there is no expiring match", async () => {
    reply([
      { expires: "2026-03-10", food: { id: 8 } },
      { expires: "2026-03-08", food: { id: 8 } },
    ]);
    reply({ results: [] });
    reply({ results: [{ name: "Rice" }] });
    expect((await request(["suggestion"])).body).toEqual({ suggestion: "Rice" });
    expect(params(2).has("foods_or_not")).toBe(false);
    expect(params(2).has("foods_or")).toBe(false);
    expect(params(2).get("makenow")).toBe("true");
  });

  it.each(["Stew", null])("falls back to a random recipe and handles an empty library (%s)", async (name) => {
    reply([]);
    reply([]);
    reply({ results: [] });
    reply({ results: name ? [{ name }] : [] });
    expect((await request(["today", "suggestion"])).body).toEqual({
      today: name,
      suggestion: name,
      ...(name ? { isSuggestion: true } : {}),
    });
    expect(params(3).get("random")).toBe("true");
    expect(params(3).has("makenow")).toBe(false);
    expect(httpProxy).toHaveBeenCalledTimes(4);
  });

  it("paginates without trusting next links and counts only known durations under 30 minutes", async () => {
    reply({
      results: [
        { working_time: 0, waiting_time: 0 },
        { working_time: 25, waiting_time: 5 },
      ],
      next: "https://other.invalid/private",
    });
    reply({ results: [{ working_time: 10, waiting_time: 19 }] });
    expect((await request(["quickRecipes"])).body).toEqual({ quickRecipes: 1 });
    expect(httpProxy.mock.calls[1][0].origin).toBe("https://example.test");
    expect(params(1).get("page")).toBe("2");
  });

  it("shares cooking history and fetches only the most cooked recipe by ID", async () => {
    reply([
      { recipe: 2, created_at: "2026-02-28" },
      { recipe: 2, created_at: "2026-03-01" },
      { recipe: 9, created_at: "2026-03-02" },
    ]);
    reply({ name: "Soup", description: "private" });
    expect((await request(["mostCooked", "cookedThisMonth", "cookLogs"])).body).toEqual({
      mostCooked: "Soup",
      cookedThisMonth: 2,
      cookLogs: 3,
    });
    expect(httpProxy.mock.calls[1][0].pathname).toBe("/recipes/api/recipe/2/");
  });

  it("uses Tandoor recipe filters and limits cards to four fields", async () => {
    [1, 2, 3, 4].forEach((count) => reply({ count }));
    expect((await request(["highlyRated", "neverCooked", "cookable", "almostCookable", "keywords"])).body).toEqual({
      highlyRated: 1,
      neverCooked: 2,
      cookable: 3,
      almostCookable: 4,
    });
    expect(params(0).get("rating_gte")).toBe("4");
    expect(params(1).get("timescooked")).toBe("0");
    expect(params(2).get("makenow")).toBe("true");
    expect(params(3).get("makenow")).toBe("1");
    expect(httpProxy).toHaveBeenCalledTimes(4);
  });

  it("rejects invalid configuration before requesting Tandoor", async () => {
    expect((await request(["unknown"])).statusCode).toBe(400);
    expect((await request("bad json")).statusCode).toBe(400);
    expect((await request(undefined, { timezone: "Bad/Zone" })).statusCode).toBe(400);
    expect((await request(undefined, { key: "" })).statusCode).toBe(400);
    expect(httpProxy).not.toHaveBeenCalled();
  });

  it("keeps upstream errors private and rejects invalid lists", async () => {
    reply({ message: "private" }, 401);
    const res = await request(["recipes"]);
    expect(res.statusCode).toBe(401);
    expect(JSON.stringify(res.body)).not.toContain("private");
    reply({});
    expect((await request(["today"])).statusCode).toBe(502);
  });
});
