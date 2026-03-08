const state = {
  cy: null,
  graph: { people: [], edges: [] },
  selectedNodeId: null,
  selectedEdge: null,
  vcModeEnabled: true,
  activeIntroPathKey: null,
  meetingPrepByPersonId: {},
  meetingPrepLoadingPersonId: null,
  meetingPrepErrorByPersonId: {},
  meetingPrepPathLookup: {},
  pinnedIntroPathKey: null,
  toastTimer: null,
  selectedImageFile: null,
  selectedImageUrl: null,
};

const graphContainer = document.getElementById("graph");
const edgeDetails = document.getElementById("edge-details");
const edgeSummary = document.getElementById("edge-summary");
const refreshBtn = document.getElementById("refresh-btn");
const addPersonForm = document.getElementById("add-person-form");
const personDetailsEmpty = document.getElementById("person-details-empty");
const personDetailsContent = document.getElementById("person-details-content");
const personSummary = document.getElementById("person-summary");
const deletePersonBtn = document.getElementById("delete-person-btn");
const toast = document.getElementById("toast");
const imageDropzone = document.getElementById("image-dropzone");
const imageFileInput = document.getElementById("image-file-input");
const imagePreviewWrap = document.getElementById("image-preview-wrap");
const imagePreview = document.getElementById("image-preview");
const extractNameInput = document.getElementById("extract-name-input");
const webSearchToggle = document.getElementById("web-search-toggle");
const extractImageBtn = document.getElementById("extract-image-btn");
const cleanFieldsBtn = document.getElementById("clean-fields-btn");
const vcModeToggle = document.getElementById("vc-mode-toggle");
const meetingPrepPanel = document.getElementById("meeting-prep-panel");
const meetingPrepStatus = document.getElementById("meeting-prep-status");
const meetingPrepBody = document.getElementById("meeting-prep-body");
const meetingCoreSummary = document.getElementById("meeting-core-summary");
const meetingHistoryList = document.getElementById("meeting-history-list");
const meetingInferredList = document.getElementById("meeting-inferred-list");
const meetingPathList = document.getElementById("meeting-path-list");

function init() {
  suppressDeprecatedConnectionUi();
  addPersonForm.addEventListener("submit", onSubmitPerson);
  deletePersonBtn.addEventListener("click", onDeletePerson);
  refreshBtn.addEventListener("click", () => {
    refreshGraph();
  });
  imageDropzone.addEventListener("click", () => imageFileInput.click());
  imageDropzone.addEventListener("dragover", onImageDragOver);
  imageDropzone.addEventListener("dragleave", onImageDragLeave);
  imageDropzone.addEventListener("drop", onImageDrop);
  imageDropzone.addEventListener("paste", onImagePaste);
  document.addEventListener("paste", onGlobalPaste);
  imageDropzone.addEventListener("keydown", onImageDropzoneKeydown);
  imageFileInput.addEventListener("change", onImageFileChosen);
  extractImageBtn.addEventListener("click", onExtractImage);
  cleanFieldsBtn.addEventListener("click", onCleanFields);
  vcModeToggle.addEventListener("change", onVcModeToggle);
  state.vcModeEnabled = Boolean(vcModeToggle.checked);

  if (!window.cytoscape) {
    showToast("Cytoscape failed to load, so graph rendering is unavailable.", true);
    return;
  }
  initGraph();
  refreshGraph();
}

function suppressDeprecatedConnectionUi() {
  const addConnectionForm = document.getElementById("add-connection-form");
  if (addConnectionForm) {
    const section = addConnectionForm.closest("section");
    if (section) {
      section.remove();
    } else {
      addConnectionForm.remove();
    }
  }

  for (const heading of document.querySelectorAll("h2")) {
    if ((heading.textContent || "").trim().toLowerCase() === "add connection") {
      const section = heading.closest("section");
      if (section) {
        section.remove();
      }
    }
  }

  const deleteEdgeBtn = document.getElementById("delete-edge-btn");
  if (deleteEdgeBtn) {
    deleteEdgeBtn.remove();
  }
}

function initGraph() {
  state.cy = window.cytoscape({
    container: graphContainer,
    elements: [],
    style: [
      {
        selector: "node",
        style: {
          label: "data(label)",
          "font-family": "Copperplate, Palatino Linotype, Book Antiqua, serif",
          "font-size": 11,
          "font-weight": 700,
          "text-valign": "center",
          "text-halign": "center",
          "background-color": "#0f766e",
          color: "#ffffff",
          "text-outline-color": "#0f766e",
          "text-outline-width": 1,
          width: 48,
          height: 48,
        },
      },
      {
        selector: "node:selected",
        style: {
          "border-width": 3,
          "border-color": "#facc15",
        },
      },
      {
        selector: "node.intro-path-node",
        style: {
          "border-width": 4,
          "border-color": "#0d9488",
          "border-opacity": 0.95,
        },
      },
      {
        selector: "edge",
        style: {
          width: "mapData(weight, 0, 10, 1.5, 6)",
          "line-color": "#2f6f63",
          opacity: 0.8,
          "curve-style": "bezier",
        },
      },
      {
        selector: "edge.directed",
        style: {
          "target-arrow-shape": "triangle",
          "target-arrow-color": "#2f6f63",
        },
      },
      {
        selector: "edge:selected",
        style: {
          "line-color": "#f59e0b",
          "target-arrow-color": "#f59e0b",
        },
      },
      {
        selector: "edge.intro-path-edge",
        style: {
          "line-color": "#0d9488",
          "target-arrow-color": "#0d9488",
          width: 6,
          opacity: 1,
        },
      },
    ],
  });

  state.cy.on("tap", "node", (event) => {
    state.selectedNodeId = event.target.id();
    state.selectedEdge = null;
    clearIntroPathHighlight();
    state.pinnedIntroPathKey = null;
    edgeDetails.classList.add("hidden");
    renderSelectedPerson();
    void loadMeetingPrepForSelected();
  });

  state.cy.on("tap", "edge", (event) => {
    state.selectedEdge = event.target.data();
    state.selectedNodeId = null;
    clearIntroPathHighlight();
    state.pinnedIntroPathKey = null;
    renderSelectedPerson();
    renderSelectedEdge();
  });

  state.cy.on("tap", (event) => {
    if (event.target !== state.cy) {
      return;
    }
    state.selectedNodeId = null;
    state.selectedEdge = null;
    clearIntroPathHighlight();
    state.pinnedIntroPathKey = null;
    edgeDetails.classList.add("hidden");
    renderSelectedPerson();
  });
}

async function refreshGraph() {
  try {
    const payload = await requestJson("GET", "/api/graph");
    state.graph = payload;
    renderGraph();
    renderSelectedPerson();
    renderSelectedEdge();
    void loadMeetingPrepForSelected({ force: true });
  } catch (error) {
    showToast(error.message, true);
  }
}

function renderGraph() {
  if (!state.cy) {
    return;
  }

  const nodeElements = state.graph.people.map((person) => ({
    data: {
      id: person.id,
      label: person.name || person.id,
    },
  }));

  const edgeElements = state.graph.edges.map((edge) => ({
    data: {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      weight: edge.weight,
      symmetric: edge.symmetric,
      contexts: edge.contexts,
    },
    classes: edge.symmetric ? "" : "directed",
  }));

  state.cy.elements().remove();
  state.cy.add([...nodeElements, ...edgeElements]);

  if (state.cy.elements().length > 0) {
    state.cy
      .layout({
        name: "cose",
        animate: true,
        fit: true,
        padding: 36,
        nodeRepulsion: 8200,
        edgeElasticity: 80,
        idealEdgeLength: 130,
      })
      .run();
  }

  if (state.selectedNodeId) {
    const selectedNode = state.cy.getElementById(state.selectedNodeId);
    if (selectedNode.nonempty()) {
      selectedNode.select();
    } else {
      state.selectedNodeId = null;
      clearIntroPathHighlight();
      state.pinnedIntroPathKey = null;
    }
  }

  if (state.selectedEdge) {
    const selectedEdge = state.cy.getElementById(state.selectedEdge.id);
    if (selectedEdge.nonempty()) {
      selectedEdge.select();
      state.selectedEdge = selectedEdge.data();
    } else {
      state.selectedEdge = null;
    }
  }
}

function renderSelectedPerson() {
  if (!state.selectedNodeId) {
    personDetailsEmpty.classList.remove("hidden");
    personDetailsContent.classList.add("hidden");
    renderMeetingPrep();
    return;
  }

  const person = state.graph.people.find((candidate) => candidate.id === state.selectedNodeId);
  if (!person) {
    state.selectedNodeId = null;
    clearIntroPathHighlight();
    state.pinnedIntroPathKey = null;
    renderSelectedPerson();
    return;
  }

  personDetailsEmpty.classList.add("hidden");
  personDetailsContent.classList.remove("hidden");
  deletePersonBtn.classList.remove("hidden");
  personSummary.textContent = formatPersonSummary(person);
  renderMeetingPrep();
}

function renderSelectedEdge() {
  if (!state.selectedEdge) {
    edgeDetails.classList.add("hidden");
    return;
  }
  const direction = state.selectedEdge.symmetric ? "<->" : "->";
  edgeSummary.textContent = `${state.selectedEdge.source} ${direction} ${state.selectedEdge.target} | distance: ${state.selectedEdge.weight}`;
  edgeDetails.classList.remove("hidden");
}

function onVcModeToggle(event) {
  state.vcModeEnabled = Boolean(event.target?.checked);
  renderSelectedPerson();
  if (state.selectedNodeId) {
    void loadMeetingPrepForSelected();
  }
}

async function loadMeetingPrepForSelected({ force = false } = {}) {
  const personId = state.selectedNodeId;
  if (!personId) {
    renderMeetingPrep();
    return;
  }
  if (!force && state.meetingPrepByPersonId[personId]) {
    renderMeetingPrep();
    return;
  }

  state.meetingPrepLoadingPersonId = personId;
  delete state.meetingPrepErrorByPersonId[personId];
  renderMeetingPrep();

  try {
    const payload = await requestJson(
      "GET",
      `/api/meeting-prep/${encodeURIComponent(personId)}?top_n=5`,
    );
    state.meetingPrepByPersonId[personId] = payload;
    delete state.meetingPrepErrorByPersonId[personId];
  } catch (error) {
    state.meetingPrepErrorByPersonId[personId] = error.message || "Meeting prep request failed.";
  } finally {
    if (state.meetingPrepLoadingPersonId === personId) {
      state.meetingPrepLoadingPersonId = null;
    }
    renderMeetingPrep();
  }
}

function renderMeetingPrep() {
  const shouldShowPanel = Boolean(state.selectedNodeId) && state.vcModeEnabled;
  if (!shouldShowPanel) {
    meetingPrepPanel.classList.add("hidden");
    meetingPrepBody.classList.add("hidden");
    meetingPrepStatus.textContent = "";
    clearMeetingPrepLists();
    clearIntroPathHighlight();
    state.meetingPrepPathLookup = {};
    state.pinnedIntroPathKey = null;
    return;
  }

  meetingPrepPanel.classList.remove("hidden");

  const personId = state.selectedNodeId;
  const payload = state.meetingPrepByPersonId[personId];
  const loading = state.meetingPrepLoadingPersonId === personId;
  const errorMessage = state.meetingPrepErrorByPersonId[personId];

  if (!payload && loading) {
    meetingPrepStatus.textContent = "Loading meeting prep...";
    meetingPrepBody.classList.add("hidden");
    clearMeetingPrepLists();
    return;
  }

  if (!payload && errorMessage) {
    meetingPrepStatus.textContent = `Meeting prep unavailable: ${errorMessage}`;
    meetingPrepBody.classList.add("hidden");
    clearMeetingPrepLists();
    clearIntroPathHighlight();
    state.meetingPrepPathLookup = {};
    state.pinnedIntroPathKey = null;
    return;
  }

  if (!payload) {
    meetingPrepStatus.textContent = "Meeting prep is not loaded yet.";
    meetingPrepBody.classList.add("hidden");
    clearMeetingPrepLists();
    return;
  }

  meetingPrepStatus.textContent = loading ? "Refreshing meeting prep..." : "";
  meetingPrepBody.classList.remove("hidden");

  const person = payload.person || {};
  const stage = person.deal_stage || "n/a";
  const lastContacted = payload.last_contacted || person.last_contacted || "n/a";
  const nextAction = payload.next_action || person.next_action || "n/a";
  meetingCoreSummary.textContent = `Stage: ${stage} | Last contacted: ${lastContacted} | Next action: ${nextAction}`;

  const history = payload.history || {};
  renderMeetingList(meetingHistoryList, [
    `Schools: ${joinValues(history.schools)}`,
    `Employers: ${joinValues(history.employers)}`,
    `Org history: ${formatDecisionHistory(history.decision_nodes)}`,
  ]);

  const inferred = Array.isArray(payload.strongest_inferred_connections)
    ? payload.strongest_inferred_connections
    : [];
  if (!inferred.length) {
    renderMeetingList(meetingInferredList, ["No inferred connections found."]);
  } else {
    renderMeetingList(
      meetingInferredList,
      inferred.map((entry) => {
        const label = entry.name ? `${entry.name} (${entry.person_id})` : entry.person_id;
        return `${label} | distance: ${entry.distance} | signal: ${formatSharedSignal(entry.shared_signal)}`;
      }),
    );
  }

  renderMeetingPaths(Array.isArray(payload.intro_paths) ? payload.intro_paths : []);
}

function clearMeetingPrepLists() {
  meetingCoreSummary.textContent = "";
  meetingHistoryList.innerHTML = "";
  meetingInferredList.innerHTML = "";
  meetingPathList.innerHTML = "";
}

function renderMeetingList(listElement, items) {
  listElement.innerHTML = "";
  for (const text of items) {
    const item = document.createElement("li");
    item.textContent = text;
    listElement.appendChild(item);
  }
}

function renderMeetingPaths(paths) {
  meetingPathList.innerHTML = "";
  state.meetingPrepPathLookup = {};

  if (!paths.length) {
    const emptyItem = document.createElement("li");
    emptyItem.textContent = "No intro paths available.";
    meetingPathList.appendChild(emptyItem);
    clearIntroPathHighlight();
    state.pinnedIntroPathKey = null;
    return;
  }

  paths.forEach((path, index) => {
    const pathKey = `${state.selectedNodeId}:${index}:${path.target_id || "target"}`;
    state.meetingPrepPathLookup[pathKey] = path;

    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "meeting-path-button";
    button.dataset.pathKey = pathKey;

    const targetLabel = path.target_name ? `${path.target_name} (${path.target_id})` : path.target_id;
    const nodeIds = Array.isArray(path.node_ids) ? path.node_ids : [];
    const hops = Number.isFinite(path.hops) ? path.hops : Math.max(0, nodeIds.length - 1);
    button.textContent = `${index + 1}. ${targetLabel} | ${nodeIds.join(" -> ")} | hops: ${hops}`;

    button.addEventListener("mouseenter", () => {
      highlightIntroPath(pathKey);
    });
    button.addEventListener("mouseleave", () => {
      if (state.pinnedIntroPathKey && state.meetingPrepPathLookup[state.pinnedIntroPathKey]) {
        highlightIntroPath(state.pinnedIntroPathKey);
      } else {
        clearIntroPathHighlight();
      }
    });
    button.addEventListener("click", () => {
      if (state.pinnedIntroPathKey === pathKey) {
        state.pinnedIntroPathKey = null;
        clearIntroPathHighlight();
      } else {
        state.pinnedIntroPathKey = pathKey;
        highlightIntroPath(pathKey);
      }
      syncPinnedPathButtons();
    });

    item.appendChild(button);
    meetingPathList.appendChild(item);
  });

  if (state.pinnedIntroPathKey && state.meetingPrepPathLookup[state.pinnedIntroPathKey]) {
    highlightIntroPath(state.pinnedIntroPathKey);
  } else {
    state.pinnedIntroPathKey = null;
    clearIntroPathHighlight();
  }
  syncPinnedPathButtons();
}

function syncPinnedPathButtons() {
  for (const button of meetingPathList.querySelectorAll(".meeting-path-button")) {
    button.classList.toggle("is-pinned", button.dataset.pathKey === state.pinnedIntroPathKey);
  }
}

function highlightIntroPath(pathKey) {
  if (pathKey === state.activeIntroPathKey) {
    return;
  }
  const path = state.meetingPrepPathLookup[pathKey];
  if (!path || !state.cy) {
    clearIntroPathHighlight();
    return;
  }

  clearIntroPathHighlight();

  const nodeIds = Array.isArray(path.node_ids) ? path.node_ids : [];
  for (const nodeId of nodeIds) {
    const node = state.cy.getElementById(nodeId);
    if (node.nonempty()) {
      node.addClass("intro-path-node");
    }
  }

  for (let index = 0; index < nodeIds.length - 1; index += 1) {
    const source = nodeIds[index];
    const target = nodeIds[index + 1];
    highlightPathEdge(source, target);
  }
  state.activeIntroPathKey = pathKey;
}

function highlightPathEdge(source, target) {
  if (!state.cy) {
    return;
  }
  const matchingEdges = state.cy.edges().filter((edge) => {
    const edgeSource = edge.data("source");
    const edgeTarget = edge.data("target");
    return (
      (edgeSource === source && edgeTarget === target) ||
      (edgeSource === target && edgeTarget === source)
    );
  });
  if (matchingEdges.length > 0) {
    matchingEdges.addClass("intro-path-edge");
  }
}

function clearIntroPathHighlight() {
  if (!state.cy) {
    return;
  }
  state.activeIntroPathKey = null;
  state.cy.nodes().removeClass("intro-path-node");
  state.cy.edges().removeClass("intro-path-edge");
}

async function onSubmitPerson(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const id = fieldValue(form, "id").trim();
  if (!id) {
    showToast("Person id is required.", true);
    return;
  }

  let payload;
  try {
    payload = buildPersonPayload(form, id);
  } catch (error) {
    showToast(error.message || "Invalid person form values.", true);
    return;
  }

  try {
    await requestJson("POST", "/api/people", payload);
    form.reset();
    state.selectedNodeId = id;
    state.selectedEdge = null;
    showToast(`Saved person ${id}.`);
    await refreshGraph();
  } catch (error) {
    showToast(error.message, true);
  }
}

function buildPersonPayload(form, id) {
  return {
    id,
    name: trimOrEmpty(fieldValue(form, "name")),
    schools: parseListField(fieldValue(form, "schools")),
    employers: parseListField(fieldValue(form, "employers")),
    location: trimOrEmpty(fieldValue(form, "location")),
    tier: numberOrNull(fieldValue(form, "tier")),
    dependency_weight: numberOrDefault(fieldValue(form, "dependency_weight"), 3),
    decision_nodes: parseJsonArrayField(fieldValue(form, "decision_nodes"), "Decision Nodes"),
    platforms: parseStringMapField(fieldValue(form, "platforms"), "Platforms"),
    societies: parseIntMapField(fieldValue(form, "societies"), "Societies", 1, 5),
    ecosystems: parseListField(fieldValue(form, "ecosystems")),
    family_friends_links: parseJsonArrayField(
      fieldValue(form, "family_friends_links"),
      "Family/Friends Links",
    ),
    notes: fieldValue(form, "notes").trim(),
  };
}

async function onDeletePerson() {
  if (!state.selectedNodeId) {
    showToast("Select a person first.", true);
    return;
  }
  const personId = state.selectedNodeId;
  const confirmed = window.confirm(`Delete person ${personId} and all connected edges?`);
  if (!confirmed) {
    return;
  }

  try {
    await requestJson("DELETE", `/api/people/${encodeURIComponent(personId)}`);
    state.selectedNodeId = null;
    showToast(`Deleted ${personId}.`);
    await refreshGraph();
  } catch (error) {
    showToast(error.message, true);
  }
}

function onImageDropzoneKeydown(event) {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    imageFileInput.click();
  }
}

function onImageDragOver(event) {
  event.preventDefault();
  imageDropzone.classList.add("drag-over");
}

function onImageDragLeave(event) {
  event.preventDefault();
  imageDropzone.classList.remove("drag-over");
}

function onImageDrop(event) {
  event.preventDefault();
  imageDropzone.classList.remove("drag-over");
  const file = event.dataTransfer?.files?.[0];
  setSelectedImageFile(file);
}

function onImagePaste(event) {
  const consumed = consumeImageFromClipboardEvent(event);
  if (consumed) {
    event.stopPropagation();
    event.preventDefault();
  }
}

function onGlobalPaste(event) {
  // Keep normal text paste behavior intact, but capture image clipboard content
  // from anywhere on the page.
  const consumed = consumeImageFromClipboardEvent(event);
  if (consumed) {
    event.preventDefault();
  }
}

function consumeImageFromClipboardEvent(event) {
  const items = event.clipboardData?.items || [];
  for (const item of items) {
    if (!item.type || !item.type.startsWith("image/")) {
      continue;
    }
    const file = item.getAsFile();
    setSelectedImageFile(file);
    return true;
  }
  return false;
}

function onImageFileChosen(event) {
  const file = event.target?.files?.[0];
  setSelectedImageFile(file);
}

function setSelectedImageFile(file) {
  if (!file) {
    return;
  }
  if (!file.type.startsWith("image/")) {
    showToast("Please choose an image file.", true);
    return;
  }
  state.selectedImageFile = file;
  if (state.selectedImageUrl) {
    URL.revokeObjectURL(state.selectedImageUrl);
  }
  state.selectedImageUrl = URL.createObjectURL(file);
  imagePreview.src = state.selectedImageUrl;
  imagePreviewWrap.classList.remove("hidden");
  showToast("Image ready. Click Extract Fields.");
}

async function onExtractImage() {
  const nameQuery = extractNameInput ? extractNameInput.value.trim() : "";
  if (!state.selectedImageFile && !nameQuery) {
    showToast("Paste/choose an image or enter a name query first.", true);
    return;
  }
  const payload = new FormData();
  if (state.selectedImageFile) {
    payload.append("image", state.selectedImageFile);
  }
  if (nameQuery) {
    payload.append("name_query", nameQuery);
  }
  payload.append("web_search", webSearchToggle.checked ? "true" : "false");
  extractImageBtn.disabled = true;
  extractImageBtn.textContent = "Extracting...";
  try {
    const response = await fetch("/api/extract-person", {
      method: "POST",
      body: payload,
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(body?.detail || "Extraction failed");
    }
    applyExtractedFields(body?.fields || {});
    if (body?.web_search_fallback && body?.warning) {
      showToast(`${body.warning} Review before saving.`);
    } else {
      showToast("Fields extracted. Review before saving.");
    }
  } catch (error) {
    showToast(error.message || "Extraction failed", true);
  } finally {
    extractImageBtn.disabled = false;
    extractImageBtn.textContent = "Extract Fields";
  }
}

async function onCleanFields() {
  const payload = {
    fields: buildCleanFieldsPayload(addPersonForm),
  };
  cleanFieldsBtn.disabled = true;
  cleanFieldsBtn.textContent = "Cleaning...";
  try {
    const body = await requestJson("POST", "/api/clean-fields", payload);
    applyCleanedFields(body?.fields || {});
    showToast("Fields cleaned. Review before saving.");
  } catch (error) {
    showToast(error.message || "Cleaning failed", true);
  } finally {
    cleanFieldsBtn.disabled = false;
    cleanFieldsBtn.textContent = "Clean Fields";
  }
}

function buildCleanFieldsPayload(form) {
  return {
    id: trimOrNull(fieldValue(form, "id")),
    name: trimOrNull(fieldValue(form, "name")),
    schools: parseListField(fieldValue(form, "schools")),
    employers: parseListField(fieldValue(form, "employers")),
    location: trimOrNull(fieldValue(form, "location")),
    tier: numberOrNull(fieldValue(form, "tier")),
    dependency_weight: numberOrNull(fieldValue(form, "dependency_weight")),
    decision_nodes: safeParseJsonArrayField(fieldValue(form, "decision_nodes")),
    platforms: safeParseStringMapField(fieldValue(form, "platforms")),
    societies: safeParseIntMapField(fieldValue(form, "societies")),
    ecosystems: parseListField(fieldValue(form, "ecosystems")),
    family_friends_links: safeParseJsonArrayField(fieldValue(form, "family_friends_links")),
    notes: trimOrNull(fieldValue(form, "notes")),
  };
}

function applyExtractedFields(fields) {
  setFieldIfPresent(addPersonForm, "id", fields.id);
  setFieldIfPresent(addPersonForm, "name", fields.name);
  setFieldIfPresent(addPersonForm, "location", fields.location);
  setListFieldIfPresent(addPersonForm, "schools", fields.schools);
  setListFieldIfPresent(addPersonForm, "employers", fields.employers);
  setFieldIfPresent(addPersonForm, "notes", fields.notes);
  setFieldIfPresent(addPersonForm, "tier", fields.tier);
  setFieldIfPresent(addPersonForm, "dependency_weight", fields.dependency_weight);
}

function applyCleanedFields(fields) {
  setFieldValue(addPersonForm, "id", fields.id);
  setFieldValue(addPersonForm, "name", fields.name);
  setFieldValue(addPersonForm, "location", fields.location);
  setFieldValue(addPersonForm, "tier", fields.tier);
  setFieldValue(addPersonForm, "dependency_weight", fields.dependency_weight);
  setListFieldValue(addPersonForm, "schools", fields.schools);
  setListFieldValue(addPersonForm, "employers", fields.employers);
  setListFieldValue(addPersonForm, "ecosystems", fields.ecosystems);
  setMapFieldValue(addPersonForm, "platforms", fields.platforms);
  setMapFieldValue(addPersonForm, "societies", fields.societies);
  setJsonFieldValue(addPersonForm, "decision_nodes", fields.decision_nodes);
  setJsonFieldValue(addPersonForm, "family_friends_links", fields.family_friends_links);
  setFieldValue(addPersonForm, "notes", fields.notes);
}

function formatPersonSummary(person) {
  const name = person.name ? `${person.name} (${person.id})` : person.id;
  const role = currentRoleLabel(person);
  const background = compactBackgroundLabel(person);
  const stage = person.deal_stage || "n/a";
  const lastContacted = person.last_contacted || "n/a";
  const nextAction = person.next_action || "n/a";
  return `Name: ${name}\nRole/Affiliation: ${role}\nBackground: ${background}\nDeal stage: ${stage}\nLast contacted: ${lastContacted}\nNext action: ${nextAction}`;
}

function currentRoleLabel(person) {
  const decisionNodes = Array.isArray(person.decision_nodes) ? person.decision_nodes : [];
  if (decisionNodes.length === 0) {
    return "n/a";
  }

  const activeNode =
    decisionNodes.find((entry) => entry?.end === null || entry?.end === "") || decisionNodes[0];
  const org = activeNode?.org || "";
  const role = activeNode?.role || "";
  if (org && role) {
    return `${role} at ${org}`;
  }
  if (org) {
    return org;
  }
  if (role) {
    return role;
  }
  return "n/a";
}

function compactBackgroundLabel(person) {
  const schools = joinValues(person.schools);
  const employers = joinValues(person.employers);
  return `schools ${schools}; employers ${employers}`;
}

function joinValues(values) {
  if (!Array.isArray(values) || values.length === 0) {
    return "n/a";
  }
  return values.join(", ");
}

function formatDecisionHistory(decisionNodes) {
  if (!Array.isArray(decisionNodes) || decisionNodes.length === 0) {
    return "n/a";
  }
  const labels = decisionNodes
    .map((node) => {
      const org = node?.org || "";
      const role = node?.role || "";
      const start = node?.start || "";
      const end = node?.end || "present";
      if (!org && !role) {
        return "";
      }
      const roleLabel = role ? ` (${role})` : "";
      const dateLabel = start ? ` ${start} to ${end}` : "";
      return `${org}${roleLabel}${dateLabel}`.trim();
    })
    .filter((entry) => entry.length > 0);
  return labels.length ? labels.join("; ") : "n/a";
}

function formatSharedSignal(sharedSignal) {
  if (!sharedSignal || typeof sharedSignal !== "object") {
    return "none";
  }

  const parts = [];
  const schoolText = joinValues(sharedSignal.schools);
  if (schoolText !== "n/a") {
    parts.push(`schools: ${schoolText}`);
  }
  const employerText = joinValues(sharedSignal.employers);
  if (employerText !== "n/a") {
    parts.push(`employers: ${employerText}`);
  }
  const ecosystemText = joinValues(sharedSignal.ecosystems);
  if (ecosystemText !== "n/a") {
    parts.push(`ecosystems: ${ecosystemText}`);
  }
  const orgText = joinValues(sharedSignal.decision_orgs);
  if (orgText !== "n/a") {
    parts.push(`org overlap: ${orgText}`);
  }
  if (sharedSignal.location_match) {
    parts.push("same location");
  }

  return parts.length ? parts.join(" | ") : "none";
}

function trimOrEmpty(value) {
  return value.trim();
}

function trimOrNull(value) {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function numberOrNull(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function numberOrDefault(value, fallback) {
  const parsed = numberOrNull(value);
  return parsed === null ? fallback : parsed;
}

function parseListField(value) {
  return value
    .split(/[,\r\n]/)
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

function parseJsonArrayField(value, fieldName) {
  const trimmed = value.trim();
  if (!trimmed) {
    return [];
  }
  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch (_error) {
    throw new Error(`${fieldName} must be valid JSON.`);
  }
  if (!Array.isArray(parsed)) {
    throw new Error(`${fieldName} must be a JSON array.`);
  }
  return parsed;
}

function parseStringMapField(value, fieldName) {
  return parseKeyValueMap(value, fieldName, (rawValue) => rawValue);
}

function parseIntMapField(value, fieldName, min, max) {
  return parseKeyValueMap(value, fieldName, (rawValue, key) => {
    const parsed = Number(rawValue);
    if (!Number.isInteger(parsed)) {
      throw new Error(`${fieldName} entry '${key}' must be an integer.`);
    }
    if (parsed < min || parsed > max) {
      throw new Error(`${fieldName} entry '${key}' must be between ${min} and ${max}.`);
    }
    return parsed;
  });
}

function safeParseJsonArrayField(value) {
  try {
    return parseJsonArrayField(value, "JSON Field");
  } catch (_error) {
    return [];
  }
}

function safeParseStringMapField(value) {
  try {
    return parseStringMapField(value, "Map Field");
  } catch (_error) {
    return {};
  }
}

function safeParseIntMapField(value) {
  try {
    return parseIntMapField(value, "Societies", 1, 5);
  } catch (_error) {
    return {};
  }
}

function parseKeyValueMap(value, fieldName, parseValue) {
  const result = {};
  const lines = value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  for (const line of lines) {
    const separatorIndex = line.indexOf("=");
    if (separatorIndex <= 0) {
      throw new Error(`${fieldName} entries must use key=value format.`);
    }
    const key = line.slice(0, separatorIndex).trim();
    const rawValue = line.slice(separatorIndex + 1).trim();
    if (!key) {
      throw new Error(`${fieldName} entries must include a key.`);
    }
    if (!rawValue) {
      throw new Error(`${fieldName} entry '${key}' must include a value.`);
    }
    result[key] = parseValue(rawValue, key);
  }
  return result;
}

function fieldValue(form, name) {
  const field = form.elements.namedItem(name);
  if (!field) {
    return "";
  }
  return field.value ?? "";
}

function setFieldIfPresent(form, name, value) {
  if (value === null || value === undefined || value === "") {
    return;
  }
  const field = form.elements.namedItem(name);
  if (!field) {
    return;
  }
  field.value = `${value}`;
}

function setListFieldIfPresent(form, name, values) {
  if (!Array.isArray(values) || values.length === 0) {
    return;
  }
  const field = form.elements.namedItem(name);
  if (!field) {
    return;
  }
  field.value = values.join(", ");
}

function setFieldValue(form, name, value) {
  const field = form.elements.namedItem(name);
  if (!field) {
    return;
  }
  field.value = value === null || value === undefined ? "" : `${value}`;
}

function setListFieldValue(form, name, values) {
  const field = form.elements.namedItem(name);
  if (!field) {
    return;
  }
  if (!Array.isArray(values) || values.length === 0) {
    field.value = "";
    return;
  }
  field.value = values.join(", ");
}

function setMapFieldValue(form, name, values) {
  const field = form.elements.namedItem(name);
  if (!field) {
    return;
  }
  if (!values || typeof values !== "object" || Array.isArray(values)) {
    field.value = "";
    return;
  }
  const lines = Object.entries(values).map(([key, raw]) => `${key}=${raw}`);
  field.value = lines.join("\n");
}

function setJsonFieldValue(form, name, values) {
  const field = form.elements.namedItem(name);
  if (!field) {
    return;
  }
  if (!Array.isArray(values) || values.length === 0) {
    field.value = "[]";
    return;
  }
  field.value = JSON.stringify(values, null, 2);
}

async function requestJson(method, url, payload = undefined) {
  const headers = {};
  const requestInit = { method, headers };
  if (payload !== undefined) {
    headers["Content-Type"] = "application/json";
    requestInit.body = JSON.stringify(payload);
  }

  const response = await fetch(url, requestInit);
  let body = null;
  try {
    body = await response.json();
  } catch (_error) {
    body = null;
  }

  if (!response.ok) {
    const detail = body?.detail || response.statusText || "Request failed";
    throw new Error(detail);
  }
  return body;
}

function showToast(message, isError = false) {
  toast.textContent = message;
  toast.style.background = isError ? "rgba(143, 31, 21, 0.95)" : "rgba(19, 34, 33, 0.92)";
  toast.classList.remove("hidden");
  if (state.toastTimer) {
    clearTimeout(state.toastTimer);
  }
  state.toastTimer = window.setTimeout(() => {
    toast.classList.add("hidden");
  }, 3200);
}

init();
