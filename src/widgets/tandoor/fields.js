import withWidgetFields from "utils/widget-fields";

const defaults = ["recipes", "shoppingItems", "planned", "today"];
const available = [
  ...defaults,
  "suggestion",
  "users",
  "keywords",
  "recipeBooks",
  "neverCooked",
  "highlyRated",
  "recentRecipes",
  "quickRecipes",
  "mostCooked",
  "lastCooked",
  "randomRecipe",
  "breakfast",
  "lunch",
  "dinner",
  "tomorrow",
  "nextMeal",
  "cookedThisMonth",
  "shoppingLists",
  "inventory",
  "expiringSoon",
  "expired",
  "nextExpiry",
  "cookable",
  "almostCookable",
  "cookLogs",
  "storage",
  "locations",
  "supermarkets",
  "foods",
];

export default function tandoorFields(widget) {
  // Docker labels can supply fields as a JSON string on the server.
  let { fields } = widget;
  if (typeof fields === "string") {
    try {
      fields = JSON.parse(fields);
    } catch {
      return [];
    }
  }
  if (fields && !Array.isArray(fields)) return [];
  const selected = withWidgetFields({ widget: { fields } }, defaults).widget.fields;
  return [
    ...new Set(
      selected
        .filter((field) => typeof field === "string")
        .map((field) => field.replace(/^tandoor\./, ""))
        .filter((field) => available.includes(field)),
    ),
  ];
}
