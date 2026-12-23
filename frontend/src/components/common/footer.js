import { ROUTES } from "../../config/app-config.js";
import { brandHtml } from "./brand.js";

// Static content comes from the approved design.
export function renderFooter(root) {
  root.innerHTML = `
  <footer class="footer">
    <div class="container footer-grid">
      <div>
        ${brandHtml(ROUTES.home, "Delish")}
        <p class="footer-tagline">Good food &amp; happy moments.</p>
        <p class="footer-about">Freshly crafted dishes, warm hospitality, and effortless online ordering for every table.</p>
      </div>
      <nav aria-label="Quick links">
        <h4>Quick Links</h4>
        <ul>
          <li><a href="${ROUTES.home}">Home</a></li>
          <li><a href="${ROUTES.about}">About Us</a></li>
          <li><a href="${ROUTES.menu}">Menu</a></li>
          <li><a href="${ROUTES.contact}">Contact</a></li>
          <li><a href="${ROUTES.cart}">Shopping Cart</a></li>
        </ul>
      </nav>
      <div>
        <h4>Opening Hours</h4>
        <ul>
          <li>Mon – Thu: 10:00 AM – 10:30 PM</li>
          <li>Fri – Sat: 10:00 AM – 11:30 PM</li>
          <li>Sunday: 11:00 AM – 10:00 PM</li>
        </ul>
      </div>
      <div>
        <h4>Contact</h4>
        <ul>
          <li>420 Market Street, Downtown</li>
          <li>(555) 234-8910 • hello@delishrestaurant.com</li>
        </ul>
      </div>
    </div>
    <div class="container footer-bottom">
      <span>© ${new Date().getFullYear()} Delish Restaurant. All rights reserved.</span>
      <span>Open Daily • 10:00 AM – 11:30 PM</span>
    </div>
  </footer>`;
}
