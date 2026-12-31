import test from "node:test";
import assert from "node:assert/strict";
import { renderRestaurantsHtml } from "../src/pages/admin/restaurants-view.js";

test("renders accessible restaurants and escapes membership-provided values", () => {
  const html = renderRestaurantsHtml([
    { id: 'r"<1>', name: "<Kitchen & Co>" },
  ]);

  assert.match(html, /&lt;Kitchen &amp; Co&gt;/);
  assert.match(html, /r&quot;&lt;1&gt;/);
});

test("renders an explicit empty state when there are no accessible restaurants", () => {
  const html = renderRestaurantsHtml([]);

  assert.match(html, /No restaurants available for this account/);
});
