export function mountUserAvatarImage(avatar, imageUrl, displayName) {
  const initials = avatar.querySelector(".avatar-initials");
  if (!initials) return;

  avatar.querySelector(".avatar-photo")?.remove();
  initials.hidden = false;
  if (!imageUrl) return;

  const image = document.createElement("img");
  image.className = "avatar-photo";
  image.alt = `Profile photo of ${displayName}`;
  image.width = 44;
  image.height = 44;
  image.addEventListener("load", () => {
    initials.hidden = true;
  }, { once: true });
  image.addEventListener("error", () => {
    image.remove();
    initials.hidden = false;
  }, { once: true });
  avatar.append(image);
  image.src = imageUrl;
}
