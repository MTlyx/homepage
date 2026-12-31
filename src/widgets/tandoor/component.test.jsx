// @vitest-environment jsdom

import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { renderWithProviders } from "test-utils/render-with-providers";
import { expectBlockValue } from "test-utils/widget-assertions";
import useWidgetAPI from "utils/proxy/use-widget-api";

import Component from "./component";

vi.mock("utils/proxy/use-widget-api", () => ({ default: vi.fn() }));

function renderWidget(response, fields) {
  useWidgetAPI.mockReturnValue(response);
  return renderWithProviders(<Component service={{ widget: { type: "tandoor", fields } }} />, {
    settings: { hideErrors: false },
  });
}

describe("widgets/tandoor/component", () => {
  it("shows all four placeholders while loading", () => {
    const { container } = renderWidget({});
    expect(container.querySelectorAll(".animate-pulse")).toHaveLength(4);
    expect(screen.getAllByText("-")).toHaveLength(4);
  });

  it.each([
    [undefined, true],
    [["inventory", "expiringSoon", "expired", "nextExpiry"], true],
    [["users", "recipes", "keywords"], false],
    [["today"], false],
  ])("uses two columns on narrow screens only for four visible fields (%j)", (fields, twoColumns) => {
    const { container } = renderWidget({}, fields);
    const layout = container.querySelector(".service-container").parentElement;
    expect(layout.classList.contains("max-[375px]:[&_.service-container]:grid-cols-2")).toBe(twoColumns);
  });

  it("shows the scheduled meal, counts and zero shopping items", () => {
    const { container } = renderWidget({ data: { recipes: 12, shoppingItems: 0, planned: 2, today: "Tacos" } });
    expectBlockValue(container, "tandoor.recipes", 12);
    expectBlockValue(container, "tandoor.shoppingItems", 0);
    expectBlockValue(container, "tandoor.planned", 2);
    expectBlockValue(container, "tandoor.today", "Tacos");
  });

  it("labels the fallback as a suggestion while respecting the today field", () => {
    const { container } = renderWidget({ data: { today: "Pasta", isSuggestion: true } }, ["today"]);
    expectBlockValue(container, "tandoor.suggestion", "Pasta");
    expect(screen.queryByText("tandoor.today")).toBeNull();
  });

  it("renders a dash when there is no meal or suggestion", () => {
    renderWidget({ data: { today: null } }, ["today"]);
    expect(screen.getByText("—")).toBeInTheDocument();
  });

  it("uses configured order, storage and the four-field limit", () => {
    const fields = ["storage", "keywords", "quickRecipes", "shoppingLists", "recipes"];
    const { container } = renderWidget(
      { data: { storage: 18.5, keywords: 4, quickRecipes: 3, shoppingLists: 2 } },
      fields,
    );
    expect(Array.from(container.querySelectorAll(".service-block-value"), (el) => el.textContent)).toEqual([
      "18.5 MB",
      "4",
      "3",
      "2",
    ]);
    expect(fields).toHaveLength(5);
  });

  it("shows API errors instead of a recipe count", () => {
    renderWidget({ error: { message: "Unauthorized" } });
    expect(screen.getByText("Unauthorized")).toBeInTheDocument();
    expect(screen.queryByText("tandoor.recipes")).toBeNull();
  });
});
