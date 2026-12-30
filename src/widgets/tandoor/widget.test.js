import { describe, expect, it } from "vitest";

import { expectWidgetConfigShape } from "test-utils/widget-config";

import tandoorProxyHandler from "./proxy";
import widget from "./widget";

describe("tandoor widget", () => {
  it("uses the summary proxy", () => {
    expectWidgetConfigShape(widget);
    expect(widget.proxyHandler).toBe(tandoorProxyHandler);
  });
});
