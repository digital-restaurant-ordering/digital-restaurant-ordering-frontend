// Shared loading / empty / error states for lists.
export const skeletonCards = (n = 4) =>
  Array.from({ length: n }, () => '<div class="card skeleton" aria-hidden="true"></div>').join("");

export const emptyStateHtml = (icon, title, text) => `
  <div class="state-box"><span class="material-icons">${icon}</span><h3>${title}</h3><p class="text-muted">${text}</p></div>`;

export const errorStateHtml = (message) => `
  <div class="state-box" role="alert"><span class="material-icons">error_outline</span><h3>Something went wrong</h3>
  <p class="text-muted">${message}</p><button class="btn btn-outline" type="button" data-retry>Try again</button></div>`;
