/**
 * Team Availability Tracker - Vanilla JavaScript Client
 * Uses the Fetch API against GET /members and PATCH /members/<id>.
 * Server database is the single source of truth (no localStorage persistence).
 */

(() => {
  "use strict";

  const elements = {
    grid: document.getElementById("members-grid"),
    totalCount: document.getElementById("total-count"),
    availableCount: document.getElementById("available-count"),
    unavailableCount: document.getElementById("unavailable-count"),
    availableNote: document.getElementById("available-note"),
    unavailableNote: document.getElementById("unavailable-note"),
    capacityFill: document.getElementById("capacity-bar-fill"),
    visibleCount: document.getElementById("visible-count"),
    emptyState: document.getElementById("empty-state"),
    emptyStateMessage: document.getElementById("empty-state-message"),
    showAllBtn: document.getElementById("show-all-btn"),
    refreshBtn: document.getElementById("refresh-btn"),
    errorBanner: document.getElementById("error-banner"),
    errorMessage: document.getElementById("error-message"),
    retryBtn: document.getElementById("retry-btn"),
    dismissErrorBtn: document.getElementById("dismiss-error-btn"),
    toast: document.getElementById("status-toast"),
    filterButtons: Array.from(document.querySelectorAll(".filter-btn")),
  };

  /** @type {Array<{id: number, name: string, role: string, available: boolean}>} */
  let members = [];
  /** @type {Set<number>} */
  const pendingIds = new Set();
  /** @type {Map<number, {card: HTMLElement, checkbox: HTMLInputElement, label: HTMLLabelElement, statusText: HTMLElement}>} */
  const cardRefs = new Map();
  let activeFilter = "all";
  let toastTimer = null;

  function getInitials(name) {
    const parts = String(name || "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (parts.length === 0) return "?";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function isValidMember(item) {
    return (
      item !== null &&
      typeof item === "object" &&
      typeof item.id === "number" &&
      typeof item.name === "string" &&
      typeof item.role === "string" &&
      typeof item.available === "boolean"
    );
  }

  function showError(message, options = {}) {
    elements.errorMessage.textContent = message;
    elements.retryBtn.hidden = !options.showRetry;
    elements.errorBanner.hidden = false;
  }

  function hideError() {
    elements.errorBanner.hidden = true;
    elements.errorMessage.textContent = "";
    elements.retryBtn.hidden = true;
  }

  function showToast(message) {
    if (toastTimer) {
      window.clearTimeout(toastTimer);
    }
    elements.toast.textContent = message;
    elements.toast.hidden = false;
    toastTimer = window.setTimeout(() => {
      elements.toast.hidden = true;
      toastTimer = null;
    }, 2400);
  }

  function updateSummary() {
    const total = members.length;
    const available = members.filter((m) => m.available === true).length;
    const unavailable = total - available;

    elements.totalCount.textContent = String(total);
    elements.availableCount.textContent = String(available);
    elements.unavailableCount.textContent = String(unavailable);

    if (total === 0) {
      elements.availableNote.textContent = "Confirmed active";
      elements.unavailableNote.textContent = "Currently away";
      elements.capacityFill.style.transform = "scaleX(0)";
    } else {
      const pct = Math.round((available / total) * 100);
      elements.availableNote.textContent = `${pct}% of team available`;
      elements.unavailableNote.textContent = `${total - available} of ${total} away`;
      elements.capacityFill.style.transform = `scaleX(${available / total})`;
    }
  }

  function applyCardState(member, refs, isPending) {
    const { card, checkbox, label, statusText } = refs;
    card.classList.toggle("is-available", member.available);
    card.classList.toggle("is-unavailable", !member.available);
    card.classList.toggle("is-pending", isPending);
    card.setAttribute("aria-busy", isPending ? "true" : "false");

    label.classList.toggle("is-disabled", isPending);
    checkbox.disabled = isPending;
    checkbox.setAttribute("aria-checked", member.available ? "true" : "false");
    checkbox.setAttribute(
      "aria-label",
      `Set ${member.name} as ${member.available ? "unavailable" : "available"}`
    );

    if (isPending) {
      statusText.textContent = "Updating…";
    } else {
      statusText.textContent = member.available ? "Available" : "Unavailable";
      checkbox.checked = member.available;
    }
  }

  function getFilteredMembers() {
    if (activeFilter === "available") {
      return members.filter((m) => m.available === true);
    }
    if (activeFilter === "unavailable") {
      return members.filter((m) => m.available === false);
    }
    return members;
  }

  function createMemberCard(member) {
    const card = document.createElement("article");
    card.className = "member-card";
    card.dataset.memberId = String(member.id);

    const header = document.createElement("div");
    header.className = "member-header";

    const avatar = document.createElement("div");
    avatar.className = "member-avatar";
    avatar.setAttribute("aria-hidden", "true");
    avatar.textContent = getInitials(member.name);

    const identity = document.createElement("div");
    identity.className = "member-identity";

    const nameEl = document.createElement("h3");
    nameEl.className = "member-name";
    nameEl.textContent = member.name;

    const roleEl = document.createElement("p");
    roleEl.className = "member-role";
    roleEl.textContent = member.role;

    identity.append(nameEl, roleEl);
    header.append(avatar, identity);

    const footer = document.createElement("div");
    footer.className = "member-footer";

    const statusGroup = document.createElement("div");
    statusGroup.className = "status-group";

    const statusDot = document.createElement("span");
    statusDot.className = "status-dot";
    statusDot.setAttribute("aria-hidden", "true");

    const statusText = document.createElement("span");
    statusText.className = "status-text";

    statusGroup.append(statusDot, statusText);

    const label = document.createElement("label");
    label.className = "toggle-label";
    label.setAttribute("for", `toggle-member-${member.id}`);

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.id = `toggle-member-${member.id}`;
    checkbox.className = "toggle-input";
    checkbox.setAttribute("role", "switch");
    checkbox.checked = member.available;

    const track = document.createElement("span");
    track.className = "toggle-track";
    track.setAttribute("aria-hidden", "true");

    const thumb = document.createElement("span");
    thumb.className = "toggle-thumb";

    track.appendChild(thumb);
    label.append(checkbox, track);
    footer.append(statusGroup, label);
    card.append(header, footer);

    const refs = { card, checkbox, label, statusText };
    cardRefs.set(member.id, refs);

    applyCardState(member, refs, pendingIds.has(member.id));

    checkbox.addEventListener("change", () => {
      handleToggleChange(member.id, checkbox.checked);
    });

    return card;
  }

  function renderMembers() {
    const visible = getFilteredMembers();
    elements.grid.setAttribute("aria-busy", "false");
    elements.grid.innerHTML = "";
    cardRefs.clear();

    if (visible.length === 0) {
      elements.emptyState.hidden = false;
      if (members.length === 0) {
        elements.emptyStateMessage.textContent = "No team members are available in the database yet.";
        elements.showAllBtn.hidden = true;
      } else if (activeFilter === "available") {
        elements.emptyStateMessage.textContent = "No team members are currently marked as available.";
        elements.showAllBtn.hidden = false;
      } else {
        elements.emptyStateMessage.textContent = "Everyone on the team is currently available.";
        elements.showAllBtn.hidden = false;
      }
      elements.visibleCount.textContent = `0 of ${members.length}`;
      return;
    }

    elements.emptyState.hidden = true;
    const fragment = document.createDocumentFragment();
    for (const member of visible) {
      fragment.appendChild(createMemberCard(member));
    }
    elements.grid.appendChild(fragment);

    elements.visibleCount.textContent =
      visible.length === members.length
        ? `${members.length} ${members.length === 1 ? "member" : "members"}`
        : `${visible.length} of ${members.length}`;
  }

  async function parseErrorMessage(response) {
    try {
      const data = await response.json();
      if (data && typeof data.error === "string" && data.error.trim()) {
        return data.error.trim();
      }
    } catch {
      // Ignore JSON parsing failure and fall back to status text.
    }
    return `Server returned HTTP ${response.status}.`;
  }

  async function handleToggleChange(memberId, requestedAvailable) {
    const member = members.find((m) => m.id === memberId);
    const refs = cardRefs.get(memberId);
    if (!member || !refs) return;

    // Guard against duplicate requests while a PATCH is already pending.
    if (pendingIds.has(memberId)) {
      refs.checkbox.checked = member.available;
      return;
    }

    const previousAvailable = member.available;
    pendingIds.add(memberId);

    // Visually dim card & disable toggle, while keeping confirmed card colour & counts unchanged.
    refs.checkbox.checked = requestedAvailable;
    applyCardState(member, refs, true);

    try {
      const response = await fetch(`/members/${encodeURIComponent(String(memberId))}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ available: requestedAvailable }),
      });

      if (!response.ok) {
        const serverMsg = await parseErrorMessage(response);
        throw new Error(serverMsg);
      }

      const updatedMember = await response.json();
      if (!isValidMember(updatedMember)) {
        throw new Error("Unexpected response received from the server.");
      }

      // Commit the server-confirmed state as the single source of truth.
      const idx = members.findIndex((m) => m.id === updatedMember.id);
      if (idx !== -1) {
        members[idx] = updatedMember;
      }

      pendingIds.delete(memberId);
      hideError();
      updateSummary();

      if (activeFilter !== "all") {
        renderMembers();
      } else {
        const latestRefs = cardRefs.get(memberId);
        if (latestRefs) {
          applyCardState(updatedMember, latestRefs, false);
        }
      }

      showToast(
        `${updatedMember.name} is now ${updatedMember.available ? "Available" : "Unavailable"}.`
      );
    } catch (error) {
      // Roll back cleanly to the last confirmed server state.
      pendingIds.delete(memberId);
      member.available = previousAvailable;

      const latestRefs = cardRefs.get(memberId);
      if (latestRefs) {
        latestRefs.checkbox.checked = previousAvailable;
        applyCardState(member, latestRefs, false);
      }
      updateSummary();

      const detail =
        !navigator.onLine || error instanceof TypeError
          ? "You appear to be offline or the server could not be reached."
          : error instanceof Error
            ? error.message
            : "The update request failed.";

      showError(
        `Could not update ${member.name}'s availability (${detail}) Previous status has been restored.`
      );
    }
  }

  async function loadMembers(options = {}) {
    elements.refreshBtn.disabled = true;
    elements.refreshBtn.classList.add("is-loading");
    if (options.showLoadingSkeleton) {
      elements.grid.setAttribute("aria-busy", "true");
    }

    try {
      const response = await fetch("/members", {
        method: "GET",
        headers: {
          Accept: "application/json",
        },
        cache: "no-store",
      });

      if (!response.ok) {
        const serverMsg = await parseErrorMessage(response);
        throw new Error(serverMsg);
      }

      const data = await response.json();
      if (!Array.isArray(data) || !data.every(isValidMember)) {
        throw new Error("Server returned an invalid member list format.");
      }

      members = data;
      hideError();
      updateSummary();
      renderMembers();

      if (options.notify) {
        showToast("Team availability refreshed.");
      }
    } catch (error) {
      const detail =
        !navigator.onLine || error instanceof TypeError
          ? "Unable to reach the server. Check your connection and try again."
          : error instanceof Error
            ? error.message
            : "Failed to load team members.";

      showError(`Could not load team availability: ${detail}`, {
        showRetry: true,
      });

      if (members.length === 0) {
        elements.grid.setAttribute("aria-busy", "false");
        elements.grid.innerHTML = "";
        elements.emptyState.hidden = false;
        elements.emptyStateMessage.textContent =
          "Team members could not be loaded from the server.";
        elements.showAllBtn.hidden = true;
      }
    } finally {
      elements.refreshBtn.disabled = false;
      elements.refreshBtn.classList.remove("is-loading");
    }
  }

  function setFilter(nextFilter) {
    activeFilter = nextFilter;
    for (const btn of elements.filterButtons) {
      const isSelected = btn.dataset.filter === nextFilter;
      btn.classList.toggle("is-active", isSelected);
      btn.setAttribute("aria-selected", isSelected ? "true" : "false");
    }
    renderMembers();
  }

  // Event listeners
  elements.refreshBtn.addEventListener("click", () => {
    loadMembers({ notify: true });
  });

  elements.retryBtn.addEventListener("click", () => {
    loadMembers({ showLoadingSkeleton: members.length === 0 });
  });

  elements.dismissErrorBtn.addEventListener("click", hideError);

  elements.showAllBtn.addEventListener("click", () => {
    setFilter("all");
  });

  for (const btn of elements.filterButtons) {
    btn.addEventListener("click", () => {
      setFilter(btn.dataset.filter || "all");
    });
  }

  // Initial load from Flask/SQLite backend
  loadMembers({ showLoadingSkeleton: true });
})();
