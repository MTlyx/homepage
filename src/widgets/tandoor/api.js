import { formatApiCall } from "utils/proxy/api-helpers";
import { httpProxy } from "utils/proxy/http";

export default function tandoorApi(widget) {
  const base = formatApiCall("{url}/api", widget);
  const headers = { ...widget.headers, Authorization: `Bearer ${widget.key}`, Accept: "application/json" };

  async function get(path, params = {}) {
    const url = new URL(`${base}/${path}/`);
    Object.entries(params).forEach(([key, value]) => {
      [value].flat().forEach((item) => url.searchParams.append(key, item));
    });
    const [status, , body] = await httpProxy(url, { method: "GET", headers });
    if (status !== 200) throw Object.assign(new Error("Tandoor request failed"), { status });
    return JSON.parse(body);
  }

  async function space() {
    try {
      return await get("space/current");
    } catch (error) {
      if (error.status !== 404) throw error;
      // Older versions only expose the list of accessible spaces.
      const data = await get("space");
      return (data.results ?? data)[0];
    }
  }

  async function count(path, params) {
    const data = await get(path, { ...params, page_size: 1 });
    if (Array.isArray(data)) return data.length;
    if (!Number.isInteger(data.count)) throw new Error("Missing count");
    return data.count;
  }

  async function firstRecipe(params) {
    const data = await get("recipe", { ...params, page_size: 1 });
    const recipes = data.results ?? data;
    if (!Array.isArray(recipes)) throw new Error("Missing recipes");
    return recipes[0]?.name ?? null;
  }

  async function list(path, params) {
    const rows = [];
    // Rebuild every page on the configured origin. Never forward credentials to a next URL.
    for (let page = 1; page <= 100; page += 1) {
      const data = await get(path, { ...params, page_size: 200, page });
      if (Array.isArray(data)) return data;
      if (!Array.isArray(data.results)) throw new Error("Missing results");
      rows.push(...data.results);
      if (!data.next) return rows;
    }
    throw new Error("Too many pages");
  }

  return { get, space, count, firstRecipe, list };
}
