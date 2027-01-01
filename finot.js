const sidebar = document.getElementById("sidebar");
const openSidebar = document.getElementById("openSidebar");
const closeSidebar = document.getElementById("closeSidebar");
const overlay = document.getElementById("overlay");

function setSidebar(open) {
  sidebar.classList.toggle("open", open);
  overlay.classList.toggle("visible", open);
  openSidebar.setAttribute("aria-expanded", String(open));
}

openSidebar.addEventListener("click", () => setSidebar(true));
closeSidebar.addEventListener("click", () => setSidebar(false));
overlay.addEventListener("click", () => setSidebar(false));

document.querySelectorAll(".nav-item").forEach((item) => {
  item.addEventListener("click", () => {
    document.querySelectorAll(".sidebar-nav .nav-item").forEach((navItem) => {
      navItem.classList.remove("active");
      navItem.removeAttribute("aria-current");
    });

    if (item.closest(".sidebar-nav")) {
      item.classList.add("active");
      item.setAttribute("aria-current", "page");
    }

    if (window.innerWidth <= 820) {
      setSidebar(false);
    }
  });
});

window.addEventListener("resize", () => {
  if (window.innerWidth > 820) {
    setSidebar(false);
  }
});

const imageInput = document.getElementById("imageInput");
const uploadArea = document.getElementById("uploadArea");
const resetImageEditsButton = document.getElementById("resetImageEdits");
const themeToggle = document.getElementById("themeToggle");
const themeToggleLabel = document.getElementById("themeToggleLabel");
const saveStatus = document.getElementById("saveStatus");
const previewCanvas = document.getElementById("previewCanvas");
const previewStage = document.getElementById("previewStage");
const emptyPreview = document.getElementById("emptyPreview");
const gradientCoverage = document.getElementById("gradientCoverage");
const gradientColor = document.getElementById("gradientColor");
const gradientPercentField = document.getElementById("gradientPercentField");
const gradientPercent = document.getElementById("gradientPercent");
const gradientPercentValue = document.getElementById("gradientPercentValue");
const cropWorkspace = document.getElementById("cropWorkspace");
const cropBox = document.getElementById("cropBox");
const centerGuides = document.getElementById("centerGuides");
const cropAspect = document.getElementById("cropAspect");
const cropToggle = document.getElementById("cropToggle");
const cropApply = document.getElementById("cropApply");
const cropCancel = document.getElementById("cropCancel");
const cropReset = document.getElementById("cropReset");
const rotation = document.getElementById("rotation");
const imageFilter = document.getElementById("imageFilter");
const flipButtons = document.querySelectorAll("[data-flip]");
const downloadButton = document.getElementById("downloadButton");
const secondTextLayer = document.querySelector(".text-layer[data-layer='2']");
const firstTextLayer = secondTextLayer.cloneNode(true);
firstTextLayer.dataset.layer = "1";
firstTextLayer.querySelectorAll("[id]").forEach((element) => {
  element.id = element.id.replace(/2$/, "");
});
firstTextLayer.querySelectorAll("[for]").forEach((element) => {
  element.htmlFor = element.htmlFor.replace(/2$/, "");
});
firstTextLayer.querySelectorAll("[aria-label], [title]").forEach((element) => {
  ["aria-label", "title"].forEach((attribute) => {
    const value = element.getAttribute(attribute);
    if (value) element.setAttribute(attribute, value.replace(/Text 2/g, "Text 1"));
  });
});
firstTextLayer.querySelector(".field-label").textContent = "Text 1";
firstTextLayer.querySelector(".rich-text").dataset.placeholder = "Type text here...";
secondTextLayer.before(firstTextLayer);

const textLayers = Array.from(document.querySelectorAll(".text-layer")).map((element) => {
  const suffix = element.dataset.layer === "1" ? "" : element.dataset.layer;
  return {
    id: element.dataset.layer,
    editor: element.querySelector(".rich-text"),
    overlay: document.getElementById(`textOverlay${suffix}`),
    color: document.getElementById(`textColor${suffix}`),
    fontFamily: document.getElementById(`fontFamily${suffix}`),
    fontSize: document.getElementById(`fontSize${suffix}`),
    lineSpacing: document.getElementById(`lineSpacing${suffix}`),
    lineSpacingValue: document.getElementById(`lineSpacingValue${suffix}`),
    x: document.getElementById(`textX${suffix}`),
    y: document.getElementById(`textY${suffix}`),
    opacity: document.getElementById(`textOpacity${suffix}`),
    strokeColor: document.getElementById(`strokeColor${suffix}`),
    strokeWidth: document.getElementById(`strokeWidth${suffix}`),
    strokeWidthValue: document.getElementById(`strokeWidthValue${suffix}`),
    shadowColor: document.getElementById(`shadowColor${suffix}`),
    shadowBlur: document.getElementById(`shadowBlur${suffix}`),
    shadowBlurValue: document.getElementById(`shadowBlurValue${suffix}`),
    shadowX: document.getElementById(`shadowX${suffix}`),
    shadowXValue: document.getElementById(`shadowXValue${suffix}`),
    shadowY: document.getElementById(`shadowY${suffix}`),
    shadowYValue: document.getElementById(`shadowYValue${suffix}`),
    shadowOpacity: document.getElementById(`shadowOpacity${suffix}`),
    shadowOpacityValue: document.getElementById(`shadowOpacityValue${suffix}`)
  };
});

let sourceImage = null;
let sourceName = "graphics-center";
let draggingLayer = null;
let baseWidth = 0;
let baseHeight = 0;
let cropRect = { x: 0, y: 0, width: 1, height: 1 };
let cropDraft = null;
let hasCrop = false;
let cropMode = false;
let cropGesture = null;
let horizontalFlip = false;
let verticalFlip = false;
let sourceFile = null;
let restoringProject = false;
let userModified = false;
let projectDatabasePromise = null;
let saveTimer = null;
let saveRevision = 0;

function setNightMode(enabled, persist = true) {
  const theme = enabled ? "dark" : "light";
  document.documentElement.dataset.theme = theme;
  themeToggle.setAttribute("aria-pressed", String(enabled));
  themeToggle.setAttribute("aria-label", `Switch to ${enabled ? "day" : "night"} mode`);
  themeToggle.title = `Switch to ${enabled ? "day" : "night"} mode`;
  themeToggleLabel.textContent = enabled ? "Day mode" : "Night mode";

  if (persist) {
    try {
      window.localStorage.setItem("finot-theme", theme);
    } catch (error) {
      reportPersistenceError("Could not save theme preference", error);
    }
  }
}

function loadThemePreference() {
  try {
    const savedTheme = window.localStorage.getItem("finot-theme");
    setNightMode(savedTheme === "dark", false);
  } catch (error) {
    setNightMode(false, false);
    reportPersistenceError("Could not restore theme preference", error);
  }
}

themeToggle.addEventListener("click", () => {
  setNightMode(document.documentElement.dataset.theme !== "dark");
  scheduleProjectSave();
});

function setSaveStatus(message, isError = false) {
  saveStatus.textContent = message;
  saveStatus.classList.toggle("error", isError);
}

function reportPersistenceError(action, error) {
  const detail = error instanceof Error ? error.message : String(error);
  setSaveStatus(`${action}: ${detail}`, true);
  console.error(`${action}:`, error);
}

function openProjectDatabase() {
  if (!window.indexedDB) {
    return Promise.reject(new Error("This browser does not support local project storage."));
  }
  if (projectDatabasePromise) return projectDatabasePromise;

  projectDatabasePromise = new Promise((resolve, reject) => {
    const request = window.indexedDB.open("finot-project", 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains("projects")) {
        request.result.createObjectStore("projects");
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      projectDatabasePromise = null;
      reject(request.error || new Error("Could not open project storage."));
    };
    request.onblocked = () => {
      projectDatabasePromise = null;
      reject(new Error("Project storage is blocked by another open editor tab."));
    };
  });

  return projectDatabasePromise;
}

function readSavedProject() {
  return openProjectDatabase().then((database) => new Promise((resolve, reject) => {
    const transaction = database.transaction("projects", "readonly");
    const request = transaction.objectStore("projects").get("latest");
    let project;
    request.onsuccess = () => {
      project = request.result;
    };
    transaction.oncomplete = () => resolve(project);
    transaction.onerror = () => reject(transaction.error || new Error("Could not read saved work."));
    transaction.onabort = () => reject(transaction.error || new Error("Reading saved work was interrupted."));
  }));
}

function writeSavedProject(project) {
  return openProjectDatabase().then((database) => new Promise((resolve, reject) => {
    const transaction = database.transaction("projects", "readwrite");
    transaction.objectStore("projects").put(project, "latest");
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error || new Error("Could not save your work."));
    transaction.onabort = () => reject(transaction.error || new Error("Saving your work was interrupted."));
  }));
}

function createProjectSnapshot() {
  return {
    version: 1,
    sourceBlob: sourceFile,
    sourceName,
    theme: document.documentElement.dataset.theme || "light",
    imageEdits: {
      cropRect: { ...cropRect },
      cropDraft: cropDraft ? { ...cropDraft } : null,
      hasCrop,
      cropMode,
      cropAspect: cropAspect.value,
      brightness: document.getElementById("brightness").value,
      contrast: document.getElementById("contrast").value,
      saturation: document.getElementById("saturation").value,
      rotation: rotation.value,
      horizontalFlip,
      verticalFlip,
      imageFilter: imageFilter.value,
      gradientCoverage: gradientCoverage.value,
      gradientColor: gradientColor.value,
      gradientPercent: gradientPercent.value
    },
    textLayers: textLayers.map((layer) => ({
      layerId: layer.id,
      html: layer.editor.innerHTML,
      color: layer.color.value,
      fontFamily: layer.fontFamily.value,
      fontSize: layer.fontSize.value,
      lineSpacing: layer.lineSpacing.value,
      x: layer.x.value,
      y: layer.y.value,
      opacity: layer.opacity.value,
      strokeColor: layer.strokeColor.value,
      strokeWidth: layer.strokeWidth.value,
      shadowColor: layer.shadowColor.value,
      shadowBlur: layer.shadowBlur.value,
      shadowX: layer.shadowX.value,
      shadowY: layer.shadowY.value,
      shadowOpacity: layer.shadowOpacity.value
    }))
  };
}

function scheduleProjectSave() {
  if (restoringProject || !sourceFile) return;
  userModified = true;
  const revision = ++saveRevision;
  clearTimeout(saveTimer);
  setSaveStatus("Saving changes...");
  saveTimer = setTimeout(() => {
    let project;
    try {
      project = createProjectSnapshot();
    } catch (error) {
      reportPersistenceError("Could not prepare saved work", error);
      return;
    }

    writeSavedProject(project).then(() => {
      if (revision === saveRevision) setSaveStatus("All changes saved");
    }, (error) => {
      if (revision === saveRevision) reportPersistenceError("Could not save changes", error);
    });
  }, 400);
}

window.addEventListener("pagehide", () => {
  if (restoringProject || !sourceFile) return;
  clearTimeout(saveTimer);
  try {
    writeSavedProject(createProjectSnapshot()).then(() => {}, (error) => {
      reportPersistenceError("Could not save changes", error);
    });
  } catch (error) {
    reportPersistenceError("Could not prepare saved work", error);
  }
});

function applySavedProject(project) {
  if (project.version !== 1 || !project.imageEdits || !Array.isArray(project.textLayers)) {
    throw new Error("The saved project has an unsupported format.");
  }

  const edits = project.imageEdits;
  sourceName = project.sourceName || "graphics-center";
  if (project.theme === "dark" || project.theme === "light") {
    setNightMode(project.theme === "dark", false);
  }
  cropRect = edits.cropRect;
  cropDraft = edits.cropDraft;
  hasCrop = Boolean(edits.hasCrop);
  cropMode = Boolean(edits.cropMode && cropDraft);
  cropAspect.value = edits.cropAspect;
  document.getElementById("brightness").value = edits.brightness;
  document.getElementById("contrast").value = edits.contrast;
  document.getElementById("saturation").value = edits.saturation;
  document.getElementById("brightnessValue").textContent = `${edits.brightness}%`;
  document.getElementById("contrastValue").textContent = `${edits.contrast}%`;
  document.getElementById("saturationValue").textContent = `${edits.saturation}%`;
  rotation.value = edits.rotation;
  horizontalFlip = Boolean(edits.horizontalFlip);
  verticalFlip = Boolean(edits.verticalFlip);
  imageFilter.value = edits.imageFilter;
  gradientCoverage.value = edits.gradientCoverage;
  gradientColor.value = edits.gradientColor;
  gradientPercent.value = edits.gradientPercent;
  gradientPercentValue.textContent = `${edits.gradientPercent}%`;
  gradientPercentField.hidden = gradientCoverage.value !== "half";
  cropWorkspace.hidden = !cropMode;
  cropToggle.hidden = cropMode;
  cropToggle.setAttribute("aria-pressed", String(cropMode));
  cropApply.hidden = !cropMode;
  cropCancel.hidden = !cropMode;
  downloadButton.disabled = cropMode;
  flipButtons.forEach((button) => {
    const flipped = button.dataset.flip === "horizontal" ? horizontalFlip : verticalFlip;
    button.setAttribute("aria-pressed", String(flipped));
  });

  const hasLayerIds = project.textLayers.some((saved) => saved && saved.layerId !== undefined);
  textLayers.forEach((layer) => {
    const savedLayer = hasLayerIds
      ? project.textLayers.find((saved) => saved && saved.layerId === layer.id)
      : project.textLayers[Number(layer.id) - 1];
    if (!savedLayer) return;
    layer.editor.innerHTML = savedLayer.html;
    layer.color.value = savedLayer.color;
    layer.fontFamily.value = savedLayer.fontFamily;
    layer.fontSize.value = savedLayer.fontSize;
    layer.lineSpacing.value = savedLayer.lineSpacing === undefined ? "125" : savedLayer.lineSpacing;
    layer.x.value = savedLayer.x;
    layer.y.value = savedLayer.y;
    layer.opacity.value = savedLayer.opacity;
    layer.strokeColor.value = savedLayer.strokeColor || "#000000";
    layer.strokeWidth.value = savedLayer.strokeWidth === undefined ? "0" : savedLayer.strokeWidth;
    layer.shadowColor.value = savedLayer.shadowColor || "#000000";
    layer.shadowBlur.value = savedLayer.shadowBlur === undefined ? "6" : savedLayer.shadowBlur;
    layer.shadowX.value = savedLayer.shadowX === undefined ? "0" : savedLayer.shadowX;
    layer.shadowY.value = savedLayer.shadowY === undefined ? "3" : savedLayer.shadowY;
    layer.shadowOpacity.value = savedLayer.shadowOpacity === undefined ? "35" : savedLayer.shadowOpacity;
  });
}

function loadImage(file, savedProject) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type || !file.type.startsWith("image/")) {
      reject(new Error("Choose a supported image file."));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(reader.error || new Error("Could not read the selected image."));
    reader.onload = (event) => {
      if (typeof event.target.result !== "string") {
        reject(new Error("The selected image could not be loaded."));
        return;
      }
      const image = new Image();
      image.onerror = () => reject(new Error("The selected image could not be decoded."));
      image.onload = () => {
        try {
          sourceFile = file;
          sourceImage = image;
          sourceName = file.name
            ? file.name.replace(/\.[^.]+$/, "") || "graphics-center"
            : "graphics-center";
          const maxDimension = 1600;
          const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
          baseWidth = Math.round(image.naturalWidth * scale);
          baseHeight = Math.round(image.naturalHeight * scale);
          previewCanvas.width = baseWidth;
          previewCanvas.height = baseHeight;
          previewCanvas.hidden = false;
          emptyPreview.hidden = true;
          resetImageEdits(false);
          if (savedProject) applySavedProject(savedProject);
          textLayers.forEach(updateTextOverlay);
          renderPreview();
          resolve();
        } catch (error) {
          reject(error);
        }
      };
      image.src = event.target.result;
    };
    reader.readAsDataURL(file);
  });
}

function resetImageEdits(render = true) {
  cropRect = { x: 0, y: 0, width: 1, height: 1 };
  cropDraft = null;
  hasCrop = false;
  cropMode = false;
  cropGesture = null;
  horizontalFlip = false;
  verticalFlip = false;
  cropWorkspace.hidden = true;
  cropToggle.hidden = false;
  cropToggle.setAttribute("aria-pressed", "false");
  cropApply.hidden = true;
  cropCancel.hidden = true;
  cropAspect.value = "free";
  rotation.value = "0";
  imageFilter.value = "none";
  gradientCoverage.value = "none";
  gradientColor.value = "#000000";
  gradientPercent.value = "50";
  gradientPercentValue.textContent = "50%";
  gradientPercentField.hidden = true;
  flipButtons.forEach((button) => button.setAttribute("aria-pressed", "false"));
  ["brightness", "contrast", "saturation"].forEach((id) => {
    document.getElementById(id).value = "100";
    document.getElementById(`${id}Value`).textContent = "100%";
  });

  downloadButton.disabled = !sourceImage;
  if (render && sourceImage) {
    textLayers.forEach(updateTextOverlay);
    renderPreview();
    scheduleProjectSave();
  }
}

resetImageEditsButton.addEventListener("click", () => resetImageEdits());

function selectImageFile(file) {
  if (!file) return;
  userModified = true;
  setSaveStatus("Loading image...");
  loadImage(file).then(() => scheduleProjectSave(), (error) => {
    reportPersistenceError("Could not load image", error);
  });
}

imageInput.addEventListener("change", (event) => selectImageFile(event.target.files[0]));

["dragenter", "dragover"].forEach((eventName) => {
  uploadArea.addEventListener(eventName, (event) => {
    event.preventDefault();
    uploadArea.classList.add("dragging");
  });
});

["dragleave", "drop"].forEach((eventName) => {
  uploadArea.addEventListener(eventName, (event) => {
    event.preventDefault();
    uploadArea.classList.remove("dragging");
  });
});

uploadArea.addEventListener("drop", (event) => selectImageFile(event.dataTransfer.files[0]));

gradientCoverage.addEventListener("change", () => {
  gradientPercentField.hidden = gradientCoverage.value !== "half";
  renderPreview();
  scheduleProjectSave();
});
gradientColor.addEventListener("input", () => {
  renderPreview();
  scheduleProjectSave();
});
gradientPercent.addEventListener("input", () => {
  gradientPercentValue.textContent = `${gradientPercent.value}%`;
  renderPreview();
  scheduleProjectSave();
});

["brightness", "contrast", "saturation"].forEach((id) => {
  const control = document.getElementById(id);
  control.addEventListener("input", () => {
    document.getElementById(`${id}Value`).textContent = `${control.value}%`;
    renderPreview();
    scheduleProjectSave();
  });
});

rotation.addEventListener("change", () => {
  renderPreview();
  scheduleProjectSave();
});
imageFilter.addEventListener("change", () => {
  renderPreview();
  scheduleProjectSave();
});
flipButtons.forEach((button) => {
  button.addEventListener("click", () => {
    if (button.dataset.flip === "horizontal") horizontalFlip = !horizontalFlip;
    else verticalFlip = !verticalFlip;
    button.setAttribute("aria-pressed", String(button.getAttribute("aria-pressed") !== "true"));
    renderPreview();
    scheduleProjectSave();
  });
});

cropToggle.addEventListener("click", () => {
  if (!sourceImage) return;
  cropMode = true;
  cropDraft = hasCrop
    ? { ...cropRect }
    : fitCropToAspect({ x: 0.1, y: 0.1, width: 0.8, height: 0.8 });
  cropWorkspace.hidden = false;
  cropToggle.hidden = true;
  cropToggle.setAttribute("aria-pressed", "true");
  cropApply.hidden = false;
  cropCancel.hidden = false;
  downloadButton.disabled = true;
  textLayers.forEach((layer) => {
    layer.overlay.hidden = true;
  });
  renderPreview();
  scheduleProjectSave();
});

cropApply.addEventListener("click", () => {
  if (!cropDraft || cropDraft.width < 0.02 || cropDraft.height < 0.02) return;
  cropRect = fitCropToAspect(cropDraft);
  hasCrop = true;
  exitCropMode();
});

cropCancel.addEventListener("click", () => exitCropMode());
cropReset.addEventListener("click", () => {
  cropRect = { x: 0, y: 0, width: 1, height: 1 };
  hasCrop = false;
  cropAspect.value = "free";
  if (cropMode) {
    cropDraft = { ...cropRect };
    updateCropBox();
  } else {
    renderPreview();
  }
  scheduleProjectSave();
});

cropAspect.addEventListener("change", () => {
  if (cropMode) {
    cropDraft = fitCropToAspect(cropDraft);
    updateCropBox();
  }
  scheduleProjectSave();
});

function exitCropMode() {
  cropMode = false;
  cropDraft = null;
  cropGesture = null;
  cropWorkspace.hidden = true;
  cropToggle.hidden = false;
  cropToggle.setAttribute("aria-pressed", "false");
  cropApply.hidden = true;
  cropCancel.hidden = true;
  downloadButton.disabled = !sourceImage;
  textLayers.forEach(updateTextOverlay);
  renderPreview();
}

function getNormalizedCropRatio() {
  if (cropAspect.value === "free") return null;
  const imageRatio = baseWidth / baseHeight;
  const ratio = cropAspect.value === "original" ? imageRatio : Number(cropAspect.value);
  return ratio / imageRatio;
}

function fitCropToAspect(rect) {
  const ratio = getNormalizedCropRatio();
  if (!ratio || rect.width <= 0 || rect.height <= 0) return rect;

  let width = rect.width;
  let height = rect.height;
  if (width / height > ratio) width = height * ratio;
  else height = width / ratio;

  width = Math.min(width, 1);
  height = Math.min(height, 1);
  return {
    x: Math.max(0, Math.min(1 - width, rect.x + (rect.width - width) / 2)),
    y: Math.max(0, Math.min(1 - height, rect.y + (rect.height - height) / 2)),
    width,
    height
  };
}

function makeCropFromAnchor(anchor, point, signX, signY) {
  let width = Math.abs(point.x - anchor.x);
  let height = Math.abs(point.y - anchor.y);
  const ratio = getNormalizedCropRatio();
  const availableWidth = signX > 0 ? 1 - anchor.x : anchor.x;
  const availableHeight = signY > 0 ? 1 - anchor.y : anchor.y;

  if (ratio) {
    if (width === 0 && height === 0) return { x: anchor.x, y: anchor.y, width: 0, height: 0 };
    if (width === 0) width = height * ratio;
    else if (height === 0) height = width / ratio;
    else if (width / height > ratio) height = width / ratio;
    else width = height * ratio;
  }

  const scale = Math.min(1, availableWidth / Math.max(width, 0.0001), availableHeight / Math.max(height, 0.0001));
  width *= scale;
  height *= scale;
  return {
    x: signX > 0 ? anchor.x : anchor.x - width,
    y: signY > 0 ? anchor.y : anchor.y - height,
    width,
    height
  };
}

function getCropPoint(event) {
  const rect = cropWorkspace.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
    y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height))
  };
}

cropWorkspace.addEventListener("pointerdown", (event) => {
  if (!cropMode) return;
  event.preventDefault();
  const point = getCropPoint(event);
  const handle = event.target.closest("[data-handle]");
  const frame = event.target.closest(".crop-box");

  if (handle) {
    const position = handle.dataset.handle.split("-");
    const signX = position[1] === "left" ? -1 : 1;
    const signY = position[0] === "top" ? -1 : 1;
    cropGesture = {
      type: "resize",
      signX,
      signY,
      anchor: {
        x: signX > 0 ? cropDraft.x : cropDraft.x + cropDraft.width,
        y: signY > 0 ? cropDraft.y : cropDraft.y + cropDraft.height
      },
      previous: { ...cropDraft }
    };
  } else if (frame) {
    cropGesture = { type: "move", start: point, previous: { ...cropDraft } };
  } else {
    cropGesture = { type: "draw", start: point, previous: { ...cropDraft } };
    cropDraft = { x: point.x, y: point.y, width: 0, height: 0 };
  }

  cropWorkspace.setPointerCapture(event.pointerId);
  updateCropBox();
});

cropWorkspace.addEventListener("pointermove", (event) => {
  if (!cropGesture) return;
  const point = getCropPoint(event);

  if (cropGesture.type === "move") {
    const dx = point.x - cropGesture.start.x;
    const dy = point.y - cropGesture.start.y;
    cropDraft = {
      ...cropGesture.previous,
      x: Math.max(0, Math.min(1 - cropGesture.previous.width, cropGesture.previous.x + dx)),
      y: Math.max(0, Math.min(1 - cropGesture.previous.height, cropGesture.previous.y + dy))
    };
  } else {
    const anchor = cropGesture.type === "draw" ? cropGesture.start : cropGesture.anchor;
    const signX = point.x >= anchor.x ? 1 : -1;
    const signY = point.y >= anchor.y ? 1 : -1;
    cropDraft = makeCropFromAnchor(anchor, point, signX, signY);
  }

  updateCropBox();
  scheduleProjectSave();
});

function finishCropGesture(event) {
  if (cropGesture && (cropDraft.width < 0.02 || cropDraft.height < 0.02)) {
    cropDraft = cropGesture.previous;
    updateCropBox();
  }
  cropGesture = null;
  if (cropWorkspace.hasPointerCapture(event.pointerId)) {
    cropWorkspace.releasePointerCapture(event.pointerId);
  }
}

cropWorkspace.addEventListener("pointerup", finishCropGesture);
cropWorkspace.addEventListener("pointercancel", finishCropGesture);

function updateCropBox() {
  if (!cropDraft) return;
  cropBox.style.left = `${cropDraft.x * 100}%`;
  cropBox.style.top = `${cropDraft.y * 100}%`;
  cropBox.style.width = `${cropDraft.width * 100}%`;
  cropBox.style.height = `${cropDraft.height * 100}%`;
}

function positionCropWorkspace() {
  if (!cropMode) return;
  const stageRect = previewStage.getBoundingClientRect();
  const imageRect = previewCanvas.getBoundingClientRect();
  cropWorkspace.style.left = `${imageRect.left - stageRect.left}px`;
  cropWorkspace.style.top = `${imageRect.top - stageRect.top}px`;
  cropWorkspace.style.width = `${imageRect.width}px`;
  cropWorkspace.style.height = `${imageRect.height}px`;
  updateCropBox();
}

window.addEventListener("resize", () => {
  if (sourceImage) renderPreview();
});

textLayers.forEach((layer) => {
  const toolbar = layer.editor.previousElementSibling;
  toolbar.querySelectorAll("[data-command]").forEach((button) => {
    button.addEventListener("mousedown", (event) => event.preventDefault());
    button.addEventListener("click", () => {
      layer.editor.focus();
      document.execCommand(button.dataset.command, false);
      updateTextOverlay(layer);
    });
  });
  toolbar.querySelectorAll("[data-size-change]").forEach((button) => {
    button.addEventListener("click", () => {
      const currentSize = Number(layer.fontSize.value) || 32;
      const step = Math.max(1, Math.round(currentSize / 20));
      const direction = Number(button.dataset.sizeChange);
      layer.fontSize.value = String(Math.max(1, currentSize + direction * step));
      updateTextOverlay(layer);
    });
  });

  layer.color.addEventListener("input", () => {
    layer.editor.focus();
    document.execCommand("foreColor", false, layer.color.value);
    updateTextOverlay(layer);
  });

  layer.fontSize.addEventListener("input", () => updateTextOverlay(layer));
  layer.lineSpacing.addEventListener("input", () => updateTextOverlay(layer));
  layer.fontFamily.addEventListener("change", () => updateTextOverlay(layer));
  layer.x.addEventListener("input", () => updateTextOverlay(layer));
  layer.y.addEventListener("input", () => updateTextOverlay(layer));
  layer.opacity.addEventListener("input", () => updateTextOverlay(layer));
  [
    layer.strokeColor,
    layer.strokeWidth,
    layer.shadowColor,
    layer.shadowBlur,
    layer.shadowX,
    layer.shadowY,
    layer.shadowOpacity
  ].forEach((control) => control.addEventListener("input", () => updateTextOverlay(layer)));
  layer.editor.addEventListener("input", () => updateTextOverlay(layer));
  layer.editor.addEventListener("blur", () => updateTextOverlay(layer));

  layer.overlay.addEventListener("pointerdown", (event) => {
    if (!sourceImage) return;
    draggingLayer = layer;
    centerGuides.hidden = false;
    positionCenterGuides();
    layer.overlay.setPointerCapture(event.pointerId);
  });

  layer.overlay.addEventListener("pointermove", (event) => {
    if (draggingLayer !== layer) return;
    const rect = previewCanvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((event.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((event.clientY - rect.top) / rect.height) * 100));
    const snapX = Math.abs(x - 50) <= 2;
    const snapY = Math.abs(y - 50) <= 2;
    layer.x.value = snapX ? 50 : Math.round(x);
    layer.y.value = snapY ? 50 : Math.round(y);
    centerGuides.classList.toggle("snap-x", snapX);
    centerGuides.classList.toggle("snap-y", snapY);
    updateTextOverlay(layer);
  });

  function finishTextDrag(event) {
    draggingLayer = null;
    centerGuides.hidden = true;
    centerGuides.classList.remove("snap-x", "snap-y");
    if (layer.overlay.hasPointerCapture(event.pointerId)) {
      layer.overlay.releasePointerCapture(event.pointerId);
    }
  }

  layer.overlay.addEventListener("pointerup", finishTextDrag);
  layer.overlay.addEventListener("pointercancel", finishTextDrag);
});

function updateTextOverlay(layer) {
  const size = Number(layer.fontSize.value);
  if (!Number.isFinite(size) || size <= 0) return;

  const lineSpacing = Number(layer.lineSpacing.value);
  const strokeWidth = Number(layer.strokeWidth.value);
  const shadowOpacity = Number(layer.shadowOpacity.value) / 100;
  const shadowColor = colorWithOpacity(layer.shadowColor.value, shadowOpacity);
  layer.overlay.hidden = !sourceImage || cropMode || !layer.editor.textContent.trim();
  layer.overlay.innerHTML = layer.editor.innerHTML;
  layer.overlay.style.opacity = layer.opacity.value / 100;
  layer.overlay.style.fontSize = `${size}px`;
  layer.overlay.style.fontFamily = `"${layer.fontFamily.value}", sans-serif`;
  layer.overlay.style.lineHeight = String(lineSpacing / 100);
  layer.editor.style.fontSize = `${size}px`;
  layer.editor.style.lineHeight = String(lineSpacing / 100);
  layer.overlay.style.color = layer.color.value;
  layer.overlay.style.textAlign = "center";
  layer.overlay.style.webkitTextStroke = `${strokeWidth}px ${layer.strokeColor.value}`;
  layer.overlay.style.textShadow = shadowOpacity > 0
    ? `${layer.shadowX.value}px ${layer.shadowY.value}px ${layer.shadowBlur.value}px ${shadowColor}`
    : "none";
  layer.strokeWidthValue.textContent = `${layer.strokeWidth.value} px`;
  layer.shadowBlurValue.textContent = `${layer.shadowBlur.value} px`;
  layer.shadowXValue.textContent = `${layer.shadowX.value} px`;
  layer.shadowYValue.textContent = `${layer.shadowY.value} px`;
  layer.shadowOpacityValue.textContent = `${layer.shadowOpacity.value}%`;
  layer.lineSpacingValue.textContent = `${layer.lineSpacing.value}%`;
  renderPreview();
  scheduleProjectSave();
}

function colorWithOpacity(color, opacity) {
  const [red, green, blue] = color.slice(1).match(/.{2}/g).map((part) => parseInt(part, 16));
  return `rgba(${red}, ${green}, ${blue}, ${opacity})`;
}

function positionTextOverlays() {
  const stageRect = previewStage.getBoundingClientRect();
  const imageRect = previewCanvas.getBoundingClientRect();
  textLayers.forEach((layer) => {
    layer.overlay.style.left = `${imageRect.left - stageRect.left + imageRect.width * layer.x.value / 100}px`;
    layer.overlay.style.top = `${imageRect.top - stageRect.top + imageRect.height * layer.y.value / 100}px`;
  });
}

function positionCenterGuides() {
  const stageRect = previewStage.getBoundingClientRect();
  const imageRect = previewCanvas.getBoundingClientRect();
  centerGuides.style.left = `${imageRect.left - stageRect.left}px`;
  centerGuides.style.top = `${imageRect.top - stageRect.top}px`;
  centerGuides.style.width = `${imageRect.width}px`;
  centerGuides.style.height = `${imageRect.height}px`;
}

function renderPreview(includeText = false, targetCanvas = previewCanvas) {
  if (!sourceImage) return;

  const editingCrop = targetCanvas === previewCanvas && cropMode;
  const activeCrop = editingCrop ? { x: 0, y: 0, width: 1, height: 1 } : cropRect;
  const cropWidth = Math.max(1, Math.round(baseWidth * activeCrop.width));
  const cropHeight = Math.max(1, Math.round(baseHeight * activeCrop.height));
  const degrees = editingCrop ? 0 : Number(rotation.value);
  const rotated = degrees === 90 || degrees === 270;
  const outputWidth = rotated ? cropHeight : cropWidth;
  const outputHeight = rotated ? cropWidth : cropHeight;
  targetCanvas.width = outputWidth;
  targetCanvas.height = outputHeight;

  const context = targetCanvas.getContext("2d");
  context.save();
  if (!editingCrop) {
    const brightness = document.getElementById("brightness").value;
    const contrast = document.getElementById("contrast").value;
    const saturation = document.getElementById("saturation").value;
    const filter = imageFilter.value === "none" ? "" : ` ${imageFilter.value}`;
    context.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)${filter}`;
  }
  context.translate(outputWidth / 2, outputHeight / 2);
  context.rotate((degrees * Math.PI) / 180);
  context.scale(editingCrop || !horizontalFlip ? 1 : -1, editingCrop || !verticalFlip ? 1 : -1);
  const sourceX = activeCrop.x * sourceImage.naturalWidth;
  const sourceY = activeCrop.y * sourceImage.naturalHeight;
  const sourceWidth = activeCrop.width * sourceImage.naturalWidth;
  const sourceHeight = activeCrop.height * sourceImage.naturalHeight;
  context.drawImage(
    sourceImage,
    sourceX,
    sourceY,
    sourceWidth,
    sourceHeight,
    -cropWidth / 2,
    -cropHeight / 2,
    cropWidth,
    cropHeight
  );
  context.restore();
  drawImageGradient(context, targetCanvas);

  if (targetCanvas === previewCanvas) {
    if (cropMode) positionCropWorkspace();
    else positionTextOverlays();
    if (!centerGuides.hidden) positionCenterGuides();
  }

  if (!includeText) return;

  const imageScale = targetCanvas.width / previewCanvas.getBoundingClientRect().width;
  textLayers.forEach((layer) => {
    const text = layer.editor.innerText.trim();
    if (!text) return;

    const canvasFontSize = Number(layer.fontSize.value) * imageScale;
    context.save();
    context.globalAlpha = layer.opacity.value / 100;
    context.font = `${canvasFontSize}px "${layer.fontFamily.value}", sans-serif`;
    context.fillStyle = layer.color.value;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.lineJoin = "round";

    const x = targetCanvas.width * (layer.x.value / 100);
    const y = targetCanvas.height * (layer.y.value / 100);
    const maxWidth = targetCanvas.width * 0.8;
    const lines = getWrappedLines(context, text, maxWidth);
    const lineHeight = canvasFontSize * Number(layer.lineSpacing.value) / 100;
    const startY = y - ((lines.length - 1) * lineHeight) / 2;
    const strokeWidth = Number(layer.strokeWidth.value) * imageScale;

    lines.forEach((line, index) => {
      const lineY = startY + index * lineHeight;
      if (strokeWidth > 0) {
        context.shadowColor = "rgba(0, 0, 0, 0)";
        context.shadowBlur = 0;
        context.strokeStyle = layer.strokeColor.value;
        context.lineWidth = strokeWidth;
        context.strokeText(line, x, lineY);
      }

      context.shadowColor = colorWithOpacity(layer.shadowColor.value, Number(layer.shadowOpacity.value) / 100);
      context.shadowBlur = Number(layer.shadowBlur.value) * imageScale;
      context.shadowOffsetX = Number(layer.shadowX.value) * imageScale;
      context.shadowOffsetY = Number(layer.shadowY.value) * imageScale;
      context.fillText(line, x, lineY);
    });
    context.restore();
  });
}

function drawImageGradient(context, targetCanvas) {
  if (gradientCoverage.value === "none") return;

  const [red, green, blue] = gradientColor.value.match(/[0-9a-f]{2}/gi).map((part) => parseInt(part, 16));
  const coverage = gradientCoverage.value === "half" ? Number(gradientPercent.value) / 100 : 1;
  const startY = targetCanvas.height * (1 - coverage);
  const gradient = context.createLinearGradient(0, startY, 0, targetCanvas.height);
  gradient.addColorStop(0, `rgba(${red}, ${green}, ${blue}, 0)`);
  gradient.addColorStop(1, `rgba(${red}, ${green}, ${blue}, 1)`);

  context.save();
  context.fillStyle = gradient;
  context.fillRect(0, startY, targetCanvas.width, targetCanvas.height - startY);
  context.restore();
}

function getWrappedLines(context, text, maxWidth) {
  const paragraphs = text.split(/\n/);
  const lines = [];

  paragraphs.forEach((paragraph) => {
    const words = paragraph.split(/\s+/);
    let line = "";
    words.forEach((word) => {
      const testLine = line ? `${line} ${word}` : word;
      if (context.measureText(testLine).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else {
        line = testLine;
      }
    });
    lines.push(line);
  });

  return lines;
}

downloadButton.addEventListener("click", () => {
  if (!sourceImage) return;
  const exportCanvas = document.createElement("canvas");
  exportCanvas.width = previewCanvas.width;
  exportCanvas.height = previewCanvas.height;
  renderPreview(true, exportCanvas);
  const link = document.createElement("a");
  link.download = `${sourceName}-with-text.png`;
  link.href = exportCanvas.toDataURL("image/png");
  link.click();
});

async function restoreSavedProject() {
  setSaveStatus("Checking for saved work...");
  try {
    const project = await readSavedProject();
    if (!project || !project.sourceBlob) {
      setSaveStatus("Ready to edit");
      return;
    }
    if (userModified) {
      setSaveStatus("Ready to edit");
      return;
    }
    if (!project.sourceBlob.type || !project.sourceBlob.type.startsWith("image/")) {
      throw new Error("The saved image is not a supported image file.");
    }

    restoringProject = true;
    try {
      await loadImage(project.sourceBlob, project);
    } catch (error) {
      restoringProject = false;
      throw error;
    }
    restoringProject = false;
    setSaveStatus("Saved work restored");
  } catch (error) {
    restoringProject = false;
    reportPersistenceError("Could not restore saved work", error);
  }
}

loadThemePreference();
restoreSavedProject();