import { escapeHtml } from "../../utils/validators.js";

export function renderRestaurantsHtml(restaurants) {
  const rows = restaurants.map((restaurant) => `
    <tr>
      <td>${escapeHtml(restaurant.name)}</td>
      <td>${escapeHtml(restaurant.id)}</td>
    </tr>
  `);

  return `
    <section class="card pad">
      <h2>Restaurants you can access</h2>
      <p class="text-muted">This list is based on your active restaurant memberships.</p>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Restaurant</th><th>Restaurant ID</th></tr></thead>
          <tbody>${rows.join("") || '<tr class="empty"><td colspan="2">No restaurants available for this account.</td></tr>'}</tbody>
        </table>
      </div>
    </section>
  `;
}
