import { mediaHtml } from "../../components/customer/cards.js";

const GALLERY = ["Wood-Fired Hearth", "Open Kitchen", "Handmade Pasta"].map((name) => ({ name, image: null }));

export function initialize() {
  document.getElementById("gallery").innerHTML = GALLERY
    .map((item) => `<figure class="card">${mediaHtml(item, "photo_camera")}<figcaption class="card-body"><h3>${item.name}</h3></figcaption></figure>`)
    .join("");
}
