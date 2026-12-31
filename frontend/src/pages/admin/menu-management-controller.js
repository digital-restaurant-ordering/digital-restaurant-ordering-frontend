function requestError(error) {
  const message = error && typeof error.message === "string" && error.message.trim()
    ? error.message
    : "The request could not be completed.";
  return { ok: false, status: 0, error: { message } };
}

function resourceState(result) {
  if (!result?.ok) {
    const unavailable = result?.status === 404 || result?.status === 501;
    return {
      status: unavailable ? "unavailable" : "error",
      data: [],
      errorMessage: result?.error?.message || (
        unavailable ? "This catalog API is unavailable." : "Catalog data could not be loaded."
      ),
    };
  }

  const data = Array.isArray(result.data) ? result.data : [];
  return {
    status: data.length ? "ready" : "empty",
    data,
    errorMessage: "",
  };
}

export function createMenuManagementController({
  fetchCategories,
  fetchMenu,
  onStateChange,
} = {}) {
  let requestSequence = 0;
  let activeController = null;
  let state = {
    status: "idle",
    restaurantId: "",
    branchId: "",
    categoriesStatus: "idle",
    categories: [],
    categoriesError: "",
    itemsStatus: "idle",
    items: [],
    itemsError: "",
  };

  function setState(nextState) {
    state = nextState;
    onStateChange?.(state);
  }

  function getState() {
    return state;
  }

  function clear() {
    activeController?.abort();
    activeController = null;
    requestSequence += 1;
    setState({
      status: "idle",
      restaurantId: "",
      branchId: "",
      categoriesStatus: "idle",
      categories: [],
      categoriesError: "",
      itemsStatus: "idle",
      items: [],
      itemsError: "",
    });
  }

  async function load({
    restaurantId = "",
    branchId = "",
    accessibleBranches = [],
  } = {}) {
    activeController?.abort();
    const sequence = ++requestSequence;
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    activeController = controller;
    const signal = controller?.signal;

    if (!restaurantId) {
      setState({
        status: "unavailable",
        restaurantId: "",
        branchId: "",
        categoriesStatus: "unavailable",
        categories: [],
        categoriesError: "Select a restaurant to load its menu categories.",
        itemsStatus: "unavailable",
        items: [],
        itemsError: "Select a restaurant and an accessible branch to load menu items.",
      });
      return state;
    }

    if (branchId && !accessibleBranches.some((branch) => branch.id === branchId)) {
      setState({
        status: "forbidden",
        restaurantId,
        branchId,
        categoriesStatus: "forbidden",
        categories: [],
        categoriesError: "The selected branch is not in the accessible branch list.",
        itemsStatus: "forbidden",
        items: [],
        itemsError: "You are not authorized to load menu items for this branch.",
      });
      return state;
    }

    setState({
      status: "loading",
      restaurantId,
      branchId,
      categoriesStatus: "loading",
      categories: [],
      categoriesError: "",
      itemsStatus: branchId ? "loading" : "needs_branch",
      items: [],
      itemsError: branchId ? "" : "Select an accessible branch to load branch-specific menu items.",
    });

    const categoryRequest = Promise.resolve()
      .then(() => fetchCategories(restaurantId, { signal }))
      .catch(requestError);
    const menuRequest = branchId
      ? Promise.resolve()
        .then(() => fetchMenu({ restaurantId, branchId, signal }))
        .catch(requestError)
      : Promise.resolve(null);

    const [categoryResult, menuResult] = await Promise.all([categoryRequest, menuRequest]);
    if (sequence !== requestSequence || signal?.aborted) return state;

    const categories = resourceState(categoryResult);
    const items = branchId ? resourceState(menuResult) : {
      status: "needs_branch",
      data: [],
      errorMessage: "Select an accessible branch to load branch-specific menu items.",
    };
    const hasError = ["error", "unavailable", "forbidden"].includes(categories.status)
      || ["error", "unavailable", "forbidden"].includes(items.status);

    setState({
      status: hasError ? "error" : "ready",
      restaurantId,
      branchId,
      categoriesStatus: categories.status,
      categories: categories.data,
      categoriesError: categories.errorMessage,
      itemsStatus: items.status,
      items: items.data,
      itemsError: items.errorMessage,
    });

    return state;
  }

  return { clear, getState, load };
}
