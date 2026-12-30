import { DateTime } from "luxon";

// Share upstream data only within the current widget request.
function once(load) {
  let promise;
  return () => {
    promise ??= load();
    return promise;
  };
}

async function mealPlan(api, now, includeNext) {
  const monday = now.startOf("week");
  // Tandoor filters by end date in its own timezone. Classify start times locally.
  const entries = await api.list("meal-plan", {
    from_date: monday.minus({ days: 1 }).toISODate(),
    to_date: includeNext ? now.plus({ days: 360 }).toISODate() : monday.plus({ days: 8 }).toISODate(),
  });
  const meals = entries
    .map((entry) => ({
      start: DateTime.fromISO(entry.from_date, { zone: now.zone }),
      type: entry.meal_type_name ?? entry.meal_type?.name ?? "",
      name: entry.title?.trim() || entry.recipe_name || entry.recipe?.name || null,
    }))
    .sort((a, b) => a.start - b.start);
  const today = meals.filter((meal) => meal.start.hasSame(now, "day"));
  return {
    planned: meals.filter(({ start }) => start.hasSame(now, "week")).length,
    today: today.find((meal) => meal.start >= now) ?? today.at(-1),
    byType: (type) => today.find((meal) => meal.type.toLowerCase() === type.toLowerCase())?.name ?? null,
    tomorrow: meals.find(({ start }) => start.hasSame(now.plus({ days: 1 }), "day"))?.name ?? null,
    nextMeal: meals.find(({ start }) => start >= now)?.name ?? null,
  };
}

async function inventory(api, now) {
  const entries = await api.list("inventory-entry");
  const dated = entries.filter((entry) => entry.expires).sort((a, b) => a.expires.localeCompare(b.expires));
  const today = now.toISODate();
  const limit = now.plus({ days: 7 }).toISODate();
  const upcoming = dated.filter((entry) => entry.expires >= today);
  const fresh = new Set(
    entries.filter((entry) => !entry.expires || entry.expires >= today).map((entry) => entry.food?.id),
  );
  const expiredOnly = dated
    .filter((entry) => entry.expires < today)
    .map((entry) => entry.food?.id)
    .filter((id) => Number.isInteger(id) && !fresh.has(id));
  return {
    expiredOnly: [...new Set(expiredOnly)],
    size: entries.length,
    soon: upcoming.filter((entry) => entry.expires <= limit),
    expired: dated.length - upcoming.length,
    next: upcoming[0]?.food?.name ?? null,
  };
}

async function suggest(api, stock) {
  const ids = [...new Set(stock.soon.map((entry) => entry.food?.id).filter(Number.isInteger))];
  // Tandoor considers positive inventory quantities available even after expiry.
  const ready = { makenow: true, random: true, foods_or_not: stock.expiredOnly.slice(0, 100), include_children: false };
  // Keep the query string short and prioritize the earliest expiry dates.
  if (ids.length) {
    const match = await api.firstRecipe({ ...ready, foods_or: ids.slice(0, 100) });
    if (match) return match;
  }
  return (await api.firstRecipe(ready)) ?? api.firstRecipe({ random: true });
}

async function mostCooked(api, logs) {
  const counts = new Map();
  logs.forEach(({ recipe }) => counts.set(recipe, (counts.get(recipe) ?? 0) + 1));
  const [id] = [...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a));
  if (!Number.isInteger(id)) return null;
  return (await api.get(`recipe/${id}`)).name;
}

export default async function summary(api, fields, now, mealTypes = {}) {
  const space = once(() => api.space());
  const meals = once(() => mealPlan(api, now, fields.includes("nextMeal")));
  const stock = once(() => inventory(api, now));
  const suggestion = once(async () => suggest(api, await stock()));
  const logs = once(() => api.list("cook-log"));
  const meal = async (type) => (await meals()).byType(mealTypes[type] ?? type);
  const result = {};
  const values = {
    recipes: async () => (await space()).recipe_count,
    shoppingItems: async () => (await api.list("shopping-list-entry")).filter((entry) => !entry.checked).length,
    planned: async () => (await meals()).planned,
    today: async () => {
      const plan = (await meals()).today;
      if (plan) return plan.name;
      const name = await suggestion();
      if (name) result.isSuggestion = true;
      return name;
    },
    suggestion,
    users: async () => (await space()).user_count,
    storage: async () => (await space()).file_size_mb,
    keywords: () => api.count("keyword"),
    recipeBooks: () => api.count("recipe-book"),
    neverCooked: () => api.count("recipe", { timescooked: 0 }),
    highlyRated: () => api.count("recipe", { rating_gte: 4 }),
    recentRecipes: () => api.count("recipe", { createdon_gte: now.minus({ days: 29 }).toISODate() }),
    quickRecipes: async () =>
      (await api.list("recipe")).filter((recipe) => {
        const minutes = recipe.working_time + recipe.waiting_time;
        return minutes > 0 && minutes < 30;
      }).length,
    mostCooked: async () => mostCooked(api, await logs()),
    lastCooked: () => api.firstRecipe({ timescooked_gte: 1, sort_order: "-lastcooked" }),
    randomRecipe: () => api.firstRecipe({ random: true }),
    breakfast: () => meal("breakfast"),
    lunch: () => meal("lunch"),
    dinner: () => meal("dinner"),
    tomorrow: async () => (await meals()).tomorrow,
    nextMeal: async () => (await meals()).nextMeal,
    cookedThisMonth: async () =>
      (await logs()).filter((log) => DateTime.fromISO(log.created_at, { zone: now.zone }).hasSame(now, "month")).length,
    shoppingLists: () => api.count("shopping-list"),
    inventory: async () => (await stock()).size,
    expiringSoon: async () => (await stock()).soon.length,
    expired: async () => (await stock()).expired,
    nextExpiry: async () => (await stock()).next,
    cookable: () => api.count("recipe", { makenow: true }),
    almostCookable: () => api.count("recipe", { makenow: 1 }),
    cookLogs: async () =>
      fields.includes("mostCooked") || fields.includes("cookedThisMonth")
        ? (await logs()).length
        : api.count("cook-log"),
    locations: () => api.count("inventory-location"),
    supermarkets: () => api.count("supermarket"),
    foods: () => api.count("food"),
  };
  await Promise.all(
    fields.map(async (field) => {
      result[field] = await values[field]();
      if (result[field] === undefined) throw new Error("Missing field");
    }),
  );
  return result;
}
