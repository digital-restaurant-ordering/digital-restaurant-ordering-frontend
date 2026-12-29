export function buildMenuUrl(currentHref, { restaurantId = "", branchId = "", categoryId = "", query = "" }) {
  const url = new URL(currentHref, "http://localhost");
  if (restaurantId) url.searchParams.set("restaurant_id", restaurantId);
  else url.searchParams.delete("restaurant_id");
  if (branchId) url.searchParams.set("branch_id", branchId);
  else url.searchParams.delete("branch_id");
  if (categoryId) url.searchParams.set("category_id", categoryId);
  else url.searchParams.delete("category_id");
  if (query.trim()) url.searchParams.set("q", query.trim());
  else url.searchParams.delete("q");
  return `${url.pathname}${url.search}${url.hash}`;
}

export function createMenuBranchController({ fetchBranches, fetchMenu, onStateChange = () => {} }) {
  let state = {
    branchesStatus: "idle",
    branches: [],
    branchId: null,
    branchError: null,
    menuStatus: "idle",
    dishes: [],
    menuError: null,
  };
  let branchRequestId = 0;
  let menuRequestId = 0;
  let branchRequest = null;
  let menuRequest = null;

  const update = (changes) => {
    state = { ...state, ...changes };
    onStateChange(state);
    return state;
  };

  async function loadMenu({ restaurantId, categoryId }) {
    menuRequest?.abort();
    menuRequest = new AbortController();
    const requestId = ++menuRequestId;
    const selectionId = branchRequestId;
    const request = menuRequest;
    const branchId = state.branchId;
    update({ menuStatus: "loading", dishes: [], menuError: null });
    try {
      const result = await fetchMenu({
        restaurantId,
        branchId: branchId || undefined,
        categoryId: categoryId || undefined,
        signal: request.signal,
      });
      if (requestId !== menuRequestId || selectionId !== branchRequestId || request.signal.aborted || result.aborted) return state;
      if (!result.ok) {
        return update({ menuStatus: "error", dishes: [], menuError: result.error?.message || "We couldn't load the menu." });
      }
      return update({ menuStatus: "ready", dishes: result.data, menuError: null });
    } catch (error) {
      if (requestId !== menuRequestId || selectionId !== branchRequestId || request.signal.aborted) return state;
      return update({ menuStatus: "error", dishes: [], menuError: error?.message || "We couldn't load the menu." });
    }
  }

  async function load({ restaurantId, requestedBranchId = "", categoryId = "" }) {
    branchRequest?.abort();
    branchRequest = new AbortController();
    const requestId = ++branchRequestId;
    update({
      branchesStatus: "loading", branches: [], branchId: null, branchError: null,
      menuStatus: "idle", dishes: [], menuError: null,
    });

    try {
      const result = await fetchBranches(restaurantId, { signal: branchRequest.signal });
      if (requestId !== branchRequestId || branchRequest.signal.aborted || result.aborted) return state;
      if (!result.ok) {
        update({ branchesStatus: "error", branches: [], branchId: null, branchError: result.error?.message || "We couldn't load branches." });
      } else {
        const branches = Array.isArray(result.data) ? result.data : [];
        const branchId = requestedBranchId
          ? (branches.some((branch) => branch.id === requestedBranchId) ? requestedBranchId : null)
          : (branches.length === 1 ? branches[0].id : null);
        update({ branchesStatus: "ready", branches, branchId, branchError: null });
      }
      await loadMenu({ restaurantId, categoryId });
      return state;
    } catch (error) {
      if (requestId !== branchRequestId || branchRequest.signal.aborted) return state;
      update({ branchesStatus: "error", branches: [], branchId: null, branchError: error?.message || "We couldn't load branches." });
      await loadMenu({ restaurantId, categoryId });
      return state;
    }
  }

  async function selectBranch(branchId, { restaurantId, categoryId = "" }) {
    if (branchId && !state.branches.some((branch) => branch.id === branchId)) return false;

    branchRequest?.abort();
    branchRequest = null;
    const selectionId = ++branchRequestId;
    menuRequestId += 1;
    menuRequest?.abort();
    menuRequest = null;
    update({ branchId: branchId || null, menuStatus: "loading", dishes: [], menuError: null });
    if (!branchId) {
      await loadMenu({ restaurantId, categoryId });
      return selectionId === branchRequestId;
    }

    const validation = new AbortController();
    branchRequest = validation;
    try {
      const result = await fetchBranches(restaurantId, { signal: validation.signal });
      if (selectionId !== branchRequestId || validation.signal.aborted || result.aborted) return false;
      if (!result.ok) {
        update({ branchesStatus: "error", branches: [], branchId: null, branchError: result.error?.message || "We couldn't load branches." });
        await loadMenu({ restaurantId, categoryId });
        return false;
      }
      const branches = Array.isArray(result.data) ? result.data : [];
      if (!branches.some((branch) => branch.id === branchId)) {
        update({ branchesStatus: "ready", branches, branchId: null, branchError: null });
        await loadMenu({ restaurantId, categoryId });
        return false;
      }
      update({ branchesStatus: "ready", branches, branchError: null });
    } catch (error) {
      if (selectionId !== branchRequestId || validation.signal.aborted) return false;
      update({ branchesStatus: "error", branches: [], branchId: null, branchError: error?.message || "We couldn't load branches." });
      await loadMenu({ restaurantId, categoryId });
      return false;
    }
    if (selectionId !== branchRequestId) return false;
    await loadMenu({ restaurantId, categoryId });
    return selectionId === branchRequestId && state.branchId === branchId;
  }

  return {
    getState: () => state,
    load,
    loadMenu,
    selectBranch,
    destroy() {
      branchRequestId += 1;
      menuRequestId += 1;
      branchRequest?.abort();
      menuRequest?.abort();
    },
  };
}
