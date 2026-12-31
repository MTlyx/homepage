---
title: Tandoor
description: Tandoor Widget Configuration
---

Generate an API token in Tandoor under `Settings > API > Generate` with the `read` scope. Set `HOMEPAGE_VAR_TANDOOR_TOKEN` in the Homepage environment. Use the base URL that Homepage can reach, without `/api`.

```yaml
- Kitchen:
    - Tandoor:
        icon: tandoor-recipes.png
        href: https://recipes.example.com
        widget:
          type: tandoor
          url: https://recipes.example.com
          key: "{{HOMEPAGE_VAR_TANDOOR_TOKEN}}"
          timezone: Europe/Paris
```

The default fields are `["recipes", "shoppingItems", "planned", "today"]`. The widget refreshes every five minutes. Set `timezone` to an IANA time zone for your kitchen. It defaults to the Homepage server's local time zone.

![Tandoor showing a planned meal and a recipe suggestion on an open day](../../assets/widget_tandoor.png)

## How Today works

If several meals are scheduled today, **Today** shows the next one, or the last one if they have all started. A custom meal title takes precedence over the recipe name.

On days without a plan, the label changes to **Suggested**. The widget tries these sources in order.

1. A recipe Tandoor marks as cookable that uses food expiring today or within seven days.
2. Any other cookable recipe.
3. A random recipe from your library, even if you need to shop.

Tandoor chooses randomly among matches at each step, so the suggestion can change on refresh. Empty results show a dash. The widget never adds meals to your plan or changes inventory.

## Choosing fields

Set `fields` under `widget` to display up to four fields in the order you choose. To keep the original layout, use `fields: ["users", "recipes", "keywords"]`.

For example, this card helps choose what to cook from the pantry.

```yaml
widget:
  type: tandoor
  url: https://recipes.example.com
  key: "{{HOMEPAGE_VAR_TANDOOR_TOKEN}}"
  fields: ["expiringSoon", "nextExpiry", "cookable", "suggestion"]
```

### Small screens

On screens narrower than 375 pixels, four fields appear in two rows of two. Cards with fewer fields keep a single row. This works with any service name and requires no custom CSS.

![The French Tandoor widget showing four fields in two rows](../../assets/widget_tandoor_mobile.png)

### Meals and shopping

| Field                          | Displays                                                                            |
| ------------------------------ | ----------------------------------------------------------------------------------- |
| `recipes`                      | Recipe count in the active space                                                    |
| `shoppingItems`                | Unchecked shopping entries visible to the token                                     |
| `planned`                      | Number of meal plans starting this week, Monday through Sunday, including past days |
| `today`                        | Today's meal or the suggestion described above                                      |
| `suggestion`                   | A suggestion, even on a planned day                                                 |
| `breakfast`, `lunch`, `dinner` | First meal of that type today                                                       |
| `tomorrow`                     | First meal tomorrow                                                                 |
| `nextMeal`                     | Next meal starting within the next 360 days                                         |
| `shoppingLists`                | Number of shopping lists                                                            |

Meal type names default to Breakfast, Lunch and Dinner. Matching ignores case. For custom names, set `mealTypes` under `widget`.

```yaml
mealTypes:
  breakfast: Petit déjeuner
  lunch: Déjeuner
  dinner: Dîner
```

### Recipes and cooking history

| Field             | Displays                                                                  |
| ----------------- | ------------------------------------------------------------------------- |
| `recipeBooks`     | Recipe books                                                              |
| `neverCooked`     | Recipes with no recorded cooks for the user                               |
| `highlyRated`     | Recipes rated at least 4 stars                                            |
| `recentRecipes`   | Recipes added in the last 30 calendar days, including today               |
| `quickRecipes`    | Recipes with a nonzero combined working and waiting time under 30 minutes |
| `randomRecipe`    | A random recipe without inventory filters                                 |
| `lastCooked`      | Most recently cooked recipe for the user                                  |
| `mostCooked`      | Most frequent recipe in visible cooking logs                              |
| `cookedThisMonth` | Visible cooking log entries this calendar month                           |
| `cookLogs`        | Total visible cooking log entries                                         |

### Pantry and space

| Field            | Displays                                                           |
| ---------------- | ------------------------------------------------------------------ |
| `inventory`      | Inventory entries in stock                                         |
| `expiringSoon`   | Entries expiring from today through seven days from now            |
| `expired`        | Entries with an expiry date before today                           |
| `nextExpiry`     | Food with the earliest expiry date today or later                  |
| `cookable`       | Recipes Tandoor says you can make now                              |
| `almostCookable` | Recipes missing at most one ingredient, including cookable recipes |
| `locations`      | Inventory locations                                                |
| `supermarkets`   | Supermarkets                                                       |
| `foods`          | Food database entries                                              |
| `users`          | Users in the active space                                          |
| `keywords`       | Keywords                                                           |
| `storage`        | Uploaded file storage in MB                                        |

## Compatibility and limits

Tested with Tandoor 2.7.12. Inventory and recipe filters depend on your Tandoor version and household settings. The two cookability counts follow Tandoor's own availability rules. For suggestions, the first two steps also exclude foods with only expired stock. The widget limits each food filter to 100 distinct foods, prioritizing the earliest upcoming expiries.

Only selected fields trigger requests. Some fields, especially `quickRecipes`, `mostCooked` and `cookedThisMonth`, can require reading multiple pages. If a list exceeds 100 pages the widget reports an error instead of showing an incomplete count.
