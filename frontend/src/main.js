// Shared bootstrap for customer pages: navbar, footer, auth listener.
import { renderNavbar } from "./components/navigation/navbar.js";
import { renderFooter } from "./components/common/footer.js";
import { initAuthListener } from "./services/auth.service.js";
import { startCustomerRouter } from "./router.js";

renderNavbar(document.getElementById("navbar-root"));
renderFooter(document.getElementById("footer-root"));
initAuthListener();
startCustomerRouter().catch((error) => {
  console.error("Customer page initialization failed.", error);
});
