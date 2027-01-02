import test from "node:test";
import assert from "node:assert/strict";
import { NAV, pageHref } from "../src/components/admin/sidebar.js";
import { getAdminPageTitle, resolveAdminView, shouldInterceptAdminLink } from "../src/pages/admin/admin-router.js";

test("resolveAdminView maps all NAV html and extensionless paths to view IDs", () => {
  for (const [id] of NAV) {
    const href = pageHref(id);
    const filename = href.replace("./", "");
    assert.equal(resolveAdminView(`/src/pages/admin/${filename}`), id);
    assert.equal(resolveAdminView(`/src/pages/admin/${filename.replace(".html", "")}`), id);
  }
  assert.equal(resolveAdminView("/src/pages/admin/notifications.html"), null);
  assert.equal(resolveAdminView("/src/pages/kitchen/kitchen.html"), null);
  assert.equal(resolveAdminView("/src/pages/customer/menu.html"), null);
});

test("getAdminPageTitle returns readable page titles for admin views", () => {
  assert.equal(getAdminPageTitle("overview"), "Overview · Delish");
  assert.equal(getAdminPageTitle("orders"), "Orders · Delish");
  assert.equal(getAdminPageTitle("tables"), "Tables · Delish");
});

test("shouldInterceptAdminLink intercepts only same-origin admin view links", () => {
  const current = "http://localhost:3000/src/pages/admin/dashboard.html";
  const makeLink = (href, attrs = {}) => ({
    href,
    target: attrs.target ?? "",
    hasAttribute: (name) => Boolean(attrs[name]),
  });

  const ordersMatch = shouldInterceptAdminLink(makeLink("http://localhost:3000/src/pages/admin/orders.html"), current);
  assert.equal(ordersMatch?.viewId, "orders");

  assert.equal(shouldInterceptAdminLink(makeLink("http://localhost:3000/src/pages/kitchen/kitchen.html"), current), null);
  assert.equal(shouldInterceptAdminLink(makeLink("https://other.example/src/pages/admin/orders.html"), current), null);
  assert.equal(shouldInterceptAdminLink(makeLink("http://localhost:3000/src/pages/admin/orders.html", { target: "_blank" }), current), null);
  assert.equal(shouldInterceptAdminLink(makeLink("http://localhost:3000/src/pages/admin/orders.html", { download: true }), current), null);
  assert.equal(shouldInterceptAdminLink(makeLink("http://localhost:3000/src/pages/admin/dashboard.html#top"), current), null);
});
