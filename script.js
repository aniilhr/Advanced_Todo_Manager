// Data model:
// state = {
//   lists: [{id, name, color, icon, archived}],
//   todos: [{
//      id, listId, title, description, dueDate, reminder,
//      priority, completed, subtasks:[{id,title,completed}],
//      createdAt
//   }],
//   selectedTodoIds: [],
//   showArchived: false
// }

const STORAGE_KEY = "advancedTodoData_v1";

let state = {
  lists: [],
  todos: [],
  selectedTodoIds: [],
  showArchived: false,
};

let currentView = { type: "list", id: null }; // or {type:'smart', smartType:'today'|'upcoming'|'overdue'|'high'|'noduedate'}

const SMART_LISTS = [
  { id: "today", label: "Today", icon: "📅" },
  { id: "upcoming", label: "Upcoming", icon: "⏭️" },
  { id: "overdue", label: "Overdue", icon: "⚠️" },
  { id: "high", label: "High Priority", icon: "🔥" },
  { id: "noduedate", label: "No Due Date", icon: "🌫️" },
];

// ---- Utility ----

function generateId() {
  return Date.now().toString(36) + Math.random().toString(16).slice(2);
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function loadState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return;
  try {
    const parsed = JSON.parse(raw);
    state = Object.assign(
      { lists: [], todos: [], selectedTodoIds: [], showArchived: false },
      parsed
    );
  } catch (e) {
    console.error("Failed to load state", e);
  }
}

function getTodayDateStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function isSameDate(str1, str2) {
  return str1 && str2 && str1 === str2;
}

function compareDateStr(a, b) {
  // return -1 if a<b, 0 if equal, 1 if a>b
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function getStartOfWeekDateStr() {
  const d = new Date();
  const day = d.getDay(); // 0-6
  const diff = d.getDate() - day + (day === 0 ? -6 : 1); // Monday as start
  d.setDate(diff);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

function getEndOfWeekDateStr() {
  const d = new Date();
  const day = d.getDay();
  const diff = d.getDate() + (7 - (day === 0 ? 7 : day));
  d.setDate(diff);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

function getListById(id) {
  return state.lists.find((l) => l.id === id);
}

function getTodosForList(listId) {
  return state.todos.filter((t) => t.listId === listId);
}

function syncParentCompletionFromSubtasks(todo) {
  if (todo.subtasks && todo.subtasks.length > 0) {
    todo.completed = todo.subtasks.every((s) => s.completed);
  }
}

function visibleLists() {
  return state.lists.filter((l) =>
    state.showArchived ? true : !l.archived
  );
}

// ---- Smart list filtering ----

function getTodosForSmartList(smartType) {
  const today = getTodayDateStr();
  const startWeek = getStartOfWeekDateStr();
  const endWeek = getEndOfWeekDateStr();

  return state.todos.filter((todo) => {
    const due = todo.dueDate || null;
    const cmpToday = compareDateStr(due, today);

    switch (smartType) {
      case "today":
        return due && isSameDate(due, today);
      case "upcoming":
        // due within this week and >= today, but not today
        return (
          due &&
          compareDateStr(due, today) === 1 &&
          compareDateStr(due, endWeek) <= 0
        );
      case "overdue":
        return due && cmpToday === -1 && !todo.completed;
      case "high":
        return todo.priority === "high";
      case "noduedate":
        return !todo.dueDate;
      default:
        return false;
    }
  });
}

// ---- Rendering ----

function renderSmartLists() {
  const container = document.getElementById("smartListContainer");
  container.innerHTML = "";
  SMART_LISTS.forEach((s) => {
    const li = document.createElement("li");
    li.className = "list-item";
    if (currentView.type === "smart" && currentView.smartType === s.id) {
      li.classList.add("active");
    }

    const dot = document.createElement("div");
    dot.className = "list-color-dot";

    const iconSpan = document.createElement("span");
    iconSpan.textContent = s.icon;

    const nameSpan = document.createElement("span");
    nameSpan.className = "list-name";
    nameSpan.textContent = s.label;

    const countSpan = document.createElement("span");
    countSpan.className = "list-count";
    countSpan.textContent = getTodosForSmartList(s.id).length;

    li.appendChild(dot);
    li.appendChild(iconSpan);
    li.appendChild(nameSpan);
    li.appendChild(countSpan);

    li.addEventListener("click", () => {
      state.selectedTodoIds = [];
      currentView = { type: "smart", smartType: s.id };
      renderAll();
    });

    container.appendChild(li);
  });
}

function renderLists() {
  const container = document.getElementById("listContainer");
  const bulkMoveSelect = document.getElementById("bulkMoveSelect");
  container.innerHTML = "";
  bulkMoveSelect.innerHTML = `<option value="">Move to list...</option>`;

  visibleLists().forEach((list) => {
    const li = document.createElement("li");
    li.className = "list-item";
    if (currentView.type === "list" && currentView.id === list.id) {
      li.classList.add("active");
    }

    const dot = document.createElement("div");
    dot.className = "list-color-dot";
    dot.style.backgroundColor = list.color || "#4b5563";

    const iconSpan = document.createElement("span");
    iconSpan.className = "list-icon-text";
    iconSpan.textContent = list.icon || "📁";

    const nameSpan = document.createElement("span");
    nameSpan.className = "list-name";
    nameSpan.textContent = list.name;

    const countSpan = document.createElement("span");
    countSpan.className = "list-count";
    const todos = getTodosForList(list.id);
    const incomplete = todos.filter((t) => !t.completed).length;
    countSpan.textContent = incomplete;

    li.appendChild(dot);
    li.appendChild(iconSpan);
    li.appendChild(nameSpan);
    li.appendChild(countSpan);

    li.addEventListener("click", () => {
      state.selectedTodoIds = [];
      currentView = { type: "list", id: list.id };
      renderAll();
    });

    container.appendChild(li);

    // bulk move option
    const opt = document.createElement("option");
    opt.value = list.id;
    opt.textContent = list.name;
    bulkMoveSelect.appendChild(opt);
  });
}

function renderHeaderForCurrentView() {
  const titleEl = document.getElementById("currentListTitle");
  const badgeEl = document.getElementById("currentListBadge");
  const iconEl = document.getElementById("currentListIcon");

  const renameBtn = document.getElementById("renameListBtn");
  const iconBtn = document.getElementById("listIconBtn");
  const colorBtn = document.getElementById("listColorBtn");
  const archiveBtn = document.getElementById("archiveListBtn");
  const deleteBtn = document.getElementById("deleteListBtn");

  if (currentView.type === "smart") {
    const smart = SMART_LISTS.find((s) => s.id === currentView.smartType);
    titleEl.textContent = smart ? smart.label : "Smart List";
    iconEl.textContent = smart ? smart.icon : "✨";

    const todos = getTodosForSmartList(currentView.smartType);
    const completed = todos.filter((t) => t.completed).length;
    badgeEl.textContent = `${completed}/${todos.length} done`;

    // disable list actions
    renameBtn.disabled = true;
    iconBtn.disabled = true;
    colorBtn.disabled = true;
    archiveBtn.disabled = true;
    deleteBtn.disabled = true;
    archiveBtn.textContent = "Archive";
  } else {
    const list = getListById(currentView.id);
    if (!list) return;
    titleEl.textContent = list.name;
    iconEl.textContent = list.icon || "📁";

    const todos = getTodosForList(list.id);
    const completed = todos.filter((t) => t.completed).length;
    badgeEl.textContent = `${completed}/${todos.length} done`;

    renameBtn.disabled = false;
    iconBtn.disabled = false;
    colorBtn.disabled = false;
    deleteBtn.disabled = false;

    // Only allow archive if all todos completed and list not empty
    const canArchive = todos.length > 0 && todos.every((t) => t.completed);
    archiveBtn.disabled = !canArchive;
    archiveBtn.textContent = list.archived ? "Unarchive" : "Archive";
  }
}

function getVisibleTodosForCurrentView() {
  if (currentView.type === "smart") {
    return getTodosForSmartList(currentView.smartType);
  } else {
    return getTodosForList(currentView.id);
  }
}

function renderTodos() {
  const listEl = document.getElementById("todoList");
  const emptyEl = document.getElementById("emptyState");

  listEl.innerHTML = "";
  const todos = getVisibleTodosForCurrentView();

  if (todos.length === 0) {
    emptyEl.hidden = false;
    return;
  }
  emptyEl.hidden = true;

  // Sort: incomplete first, then by due date
  todos.sort((a, b) => {
    if (a.completed !== b.completed) {
      return a.completed ? 1 : -1;
    }
    return compareDateStr(a.dueDate || "", b.dueDate || "");
  });

  todos.forEach((todo) => {
    const li = document.createElement("li");
    li.className = "todo-item";
    if (todo.completed) li.classList.add("completed");

    const checkboxColumn = document.createElement("div");
    checkboxColumn.className = "todo-checkbox-column";

    const selectCheckbox = document.createElement("input");
    selectCheckbox.type = "checkbox";
    selectCheckbox.title = "Select for bulk actions";
    selectCheckbox.checked = state.selectedTodoIds.includes(todo.id);
    selectCheckbox.addEventListener("change", () => {
      if (selectCheckbox.checked) {
        if (!state.selectedTodoIds.includes(todo.id)) {
          state.selectedTodoIds.push(todo.id);
        }
      } else {
        state.selectedTodoIds = state.selectedTodoIds.filter(
          (id) => id !== todo.id
        );
      }
      saveState();
      renderBulkSection();
    });

    const completeCheckbox = document.createElement("input");
    completeCheckbox.type = "checkbox";
    completeCheckbox.title = "Mark complete";
    completeCheckbox.checked = todo.completed;

    if (todo.subtasks && todo.subtasks.length > 0) {
      // Parent completion is derived from subtasks
      completeCheckbox.disabled = true;
      syncParentCompletionFromSubtasks(todo);
    } else {
      completeCheckbox.disabled = false;
      completeCheckbox.addEventListener("change", () => {
        todo.completed = completeCheckbox.checked;
        saveState();
        renderAll();
      });
    }

    checkboxColumn.appendChild(selectCheckbox);
    checkboxColumn.appendChild(completeCheckbox);

    const main = document.createElement("div");
    main.className = "todo-main";

    const header = document.createElement("div");
    header.className = "todo-header";

    const title = document.createElement("h4");
    title.className = "todo-title";
    title.textContent = todo.title;
    if (todo.completed) title.classList.add("completed");

    header.appendChild(title);

    const meta = document.createElement("div");
    meta.className = "todo-meta";

    if (todo.priority) {
      const prioritySpan = document.createElement("span");
      prioritySpan.className = "priority-pill";
      if (todo.priority === "low") prioritySpan.classList.add("priority-low");
      if (todo.priority === "medium")
        prioritySpan.classList.add("priority-medium");
      if (todo.priority === "high") prioritySpan.classList.add("priority-high");
      prioritySpan.textContent = todo.priority.toUpperCase();
      meta.appendChild(prioritySpan);
    }

    if (todo.dueDate) {
      const dueSpan = document.createElement("span");
      dueSpan.textContent = `Due: ${todo.dueDate}`;
      meta.appendChild(dueSpan);
    } else {
      const ndSpan = document.createElement("span");
      ndSpan.textContent = "No due date";
      meta.appendChild(ndSpan);
    }

    if (todo.reminder) {
      const remSpan = document.createElement("span");
      remSpan.textContent = "⏰ Reminder set";
      meta.appendChild(remSpan);
    }

    if (todo.description) {
      const noteSpan = document.createElement("span");
      noteSpan.textContent = "📝 Notes";
      meta.appendChild(noteSpan);
    }

    if (todo.subtasks && todo.subtasks.length > 0) {
      const subSpan = document.createElement("span");
      const completedSubs = todo.subtasks.filter((s) => s.completed).length;
      subSpan.textContent = `Subtasks: ${completedSubs}/${todo.subtasks.length}`;
      meta.appendChild(subSpan);
    }

    main.appendChild(header);
    main.appendChild(meta);

    if (todo.description) {
      const descP = document.createElement("p");
      descP.className = "todo-description";
      descP.textContent = todo.description;
      main.appendChild(descP);
    }

    // Subtasks
    const subtasksWrapper = document.createElement("div");
    subtasksWrapper.className = "subtasks";

    const subtasksHeader = document.createElement("div");
    subtasksHeader.className = "subtasks-header";

    const shtitle = document.createElement("span");
    shtitle.textContent = "Subtasks";

    const shcontrols = document.createElement("span");
    const collapseBtn = document.createElement("button");
    collapseBtn.type = "button";
    collapseBtn.className = "secondary-btn small";
    collapseBtn.textContent = "Toggle";
    let collapsed = false;
    collapseBtn.addEventListener("click", () => {
      collapsed = !collapsed;
      subList.style.display = collapsed ? "none" : "";
      addRow.style.display = collapsed ? "none" : "";
    });

    shcontrols.appendChild(collapseBtn);
    subtasksHeader.appendChild(shtitle);
    subtasksHeader.appendChild(shcontrols);

    const subList = document.createElement("ul");
    subList.className = "subtask-list";

    (todo.subtasks || []).forEach((s) => {
      const sLi = document.createElement("li");
      sLi.className = "subtask-item";

      const sChk = document.createElement("input");
      sChk.type = "checkbox";
      sChk.checked = s.completed;
      sChk.addEventListener("change", () => {
        s.completed = sChk.checked;
        syncParentCompletionFromSubtasks(todo);
        saveState();
        renderAll();
      });

      const sSpan = document.createElement("span");
      sSpan.textContent = s.title;
      if (s.completed) sSpan.classList.add("completed");

      sLi.appendChild(sChk);
      sLi.appendChild(sSpan);
      subList.appendChild(sLi);
    });

    const addRow = document.createElement("div");
    addRow.className = "subtask-add-row";
    const subInput = document.createElement("input");
    subInput.type = "text";
    subInput.placeholder = "Add subtask...";

    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "secondary-btn small";
    addBtn.textContent = "+";
    addBtn.addEventListener("click", () => {
      const title = subInput.value.trim();
      if (!title) return;
      if (!todo.subtasks) todo.subtasks = [];
      todo.subtasks.push({
        id: generateId(),
        title,
        completed: false,
      });
      syncParentCompletionFromSubtasks(todo);
      subInput.value = "";
      saveState();
      renderAll();
    });

    subInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        addBtn.click();
      }
    });

    addRow.appendChild(subInput);
    addRow.appendChild(addBtn);

    subtasksWrapper.appendChild(subtasksHeader);
    subtasksWrapper.appendChild(subList);
    subtasksWrapper.appendChild(addRow);

    main.appendChild(subtasksWrapper);

    // Actions (right column)
    const actions = document.createElement("div");
    actions.className = "todo-actions";

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "danger-btn small";
    deleteBtn.textContent = "Delete";
    deleteBtn.addEventListener("click", () => {
      state.todos = state.todos.filter((t) => t.id !== todo.id);
      state.selectedTodoIds = state.selectedTodoIds.filter(
        (id) => id !== todo.id
      );
      saveState();
      renderAll();
    });

    actions.appendChild(deleteBtn);

    li.appendChild(checkboxColumn);
    li.appendChild(main);
    li.appendChild(actions);

    listEl.appendChild(li);
  });
}

function renderBulkSection() {
  const bulkSection = document.getElementById("bulkSection");
  const bulkCount = document.getElementById("bulkCount");
  const count = state.selectedTodoIds.length;
  if (count === 0) {
    bulkSection.hidden = true;
  } else {
    bulkSection.hidden = false;
    bulkCount.textContent = `${count} selected`;
  }
}

function renderAll() {
  saveState();
  renderSmartLists();
  renderLists();
  renderHeaderForCurrentView();
  renderTodos();
  renderBulkSection();
}

// ---- Event handlers ----

function handleAddList() {
  const name = prompt("List name:");
  if (!name) return;
  const color = "#2563eb";
  const list = {
    id: generateId(),
    name: name.trim(),
    color,
    icon: "📁",
    archived: false,
  };
  state.lists.push(list);
  if (!currentView.id || currentView.type !== "list") {
    currentView = { type: "list", id: list.id };
  }
  saveState();
  renderAll();
}

function handleRenameList() {
  if (currentView.type !== "list") return;
  const list = getListById(currentView.id);
  if (!list) return;
  const name = prompt("New list name:", list.name);
  if (!name) return;
  list.name = name.trim();
  saveState();
  renderAll();
}

function handleSetListIcon() {
  if (currentView.type !== "list") return;
  const list = getListById(currentView.id);
  if (!list) return;
  const icon = prompt("Enter emoji/icon for this list:", list.icon || "📁");
  if (!icon) return;
  list.icon = icon;
  saveState();
  renderAll();
}

function handleSetListColor() {
  if (currentView.type !== "list") return;
  const picker = document.getElementById("hiddenColorPicker");
  const list = getListById(currentView.id);
  if (!list) return;
  picker.value = list.color || "#2563eb";
  picker.onchange = (e) => {
    list.color = e.target.value;
    saveState();
    renderAll();
  };
  picker.click();
}

function handleArchiveList() {
  if (currentView.type !== "list") return;
  const list = getListById(currentView.id);
  if (!list) return;
  list.archived = !list.archived;
  saveState();
  renderAll();
}

function handleDeleteList() {
  if (currentView.type !== "list") return;
  const list = getListById(currentView.id);
  if (!list) return;
  const todos = getTodosForList(list.id);
  if (todos.length > 0) {
    alert("You can only delete an empty list. Delete its todos first.");
    return;
  }
  if (!confirm(`Delete list "${list.name}"?`)) return;
  state.lists = state.lists.filter((l) => l.id !== list.id);
  if (state.lists.length > 0) {
    currentView = { type: "list", id: state.lists[0].id };
  } else {
    currentView = { type: "smart", smartType: "today" };
  }
  saveState();
  renderAll();
}

function handleNewTodoSubmit(e) {
  e.preventDefault();
  const titleInput = document.getElementById("todoTitle");
  const descInput = document.getElementById("todoDescription");
  const dueInput = document.getElementById("todoDueDate");
  const remInput = document.getElementById("todoReminder");
  const prioritySelect = document.getElementById("todoPriority");

  const title = titleInput.value.trim();
  if (!title) return;

  // For smart views, assign to first visible list
  let listId = null;
  if (currentView.type === "list") {
    listId = currentView.id;
  } else {
    const lists = visibleLists();
    if (lists.length === 0) {
      alert("Create a list first.");
      return;
    }
    listId = lists[0].id;
  }

  const todo = {
    id: generateId(),
    listId,
    title,
    description: descInput.value.trim(),
    dueDate: dueInput.value || null,
    reminder: remInput.value || null,
    priority: prioritySelect.value,
    completed: false,
    subtasks: [],
    createdAt: new Date().toISOString(),
  };

  state.todos.push(todo);

  titleInput.value = "";
  descInput.value = "";
  dueInput.value = "";
  remInput.value = "";
  prioritySelect.value = "medium";

  saveState();
  renderAll();
}

// Bulk actions

function handleBulkSelectAll() {
  const visible = getVisibleTodosForCurrentView();
  state.selectedTodoIds = visible.map((t) => t.id);
  saveState();
  renderBulkSection();
}

function handleBulkClear() {
  state.selectedTodoIds = [];
  saveState();
  renderBulkSection();
}

function handleBulkComplete(flag) {
  state.todos.forEach((t) => {
    if (state.selectedTodoIds.includes(t.id)) {
      if (t.subtasks && t.subtasks.length > 0) {
        t.subtasks.forEach((s) => (s.completed = flag));
        syncParentCompletionFromSubtasks(t);
      } else {
        t.completed = flag;
      }
    }
  });
  saveState();
  renderAll();
}

function handleBulkDelete() {
  if (!confirm("Delete all selected todos?")) return;
  state.todos = state.todos.filter(
    (t) => !state.selectedTodoIds.includes(t.id)
  );
  state.selectedTodoIds = [];
  saveState();
  renderAll();
}

function handleBulkMove(e) {
  const targetListId = e.target.value;
  if (!targetListId) return;
  state.todos.forEach((t) => {
    if (state.selectedTodoIds.includes(t.id)) {
      t.listId = targetListId;
    }
  });
  saveState();
  renderAll();
  e.target.value = "";
}

function handleBulkPriority(e) {
  const val = e.target.value;
  if (!val) return;
  state.todos.forEach((t) => {
    if (state.selectedTodoIds.includes(t.id)) {
      t.priority = val;
    }
  });
  saveState();
  renderAll();
  e.target.value = "";
}

// Export / Import

function handleExport() {
  const dataStr = JSON.stringify(state, null, 2);
  const blob = new Blob([dataStr], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "todo-data.json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function handleImport(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    try {
      const data = JSON.parse(ev.target.result);
      if (!data.lists || !data.todos) {
        alert("Invalid JSON format.");
        return;
      }
      state = Object.assign(
        { lists: [], todos: [], selectedTodoIds: [], showArchived: false },
        data
      );
      // Reset current view
      if (state.lists.length > 0) {
        currentView = { type: "list", id: state.lists[0].id };
      } else {
        currentView = { type: "smart", smartType: "today" };
      }
      saveState();
      renderAll();
    } catch (err) {
      console.error(err);
      alert("Failed to parse JSON.");
    }
  };
  reader.readAsText(file);
}

// Reminders: simple interval check

function checkReminders() {
  const now = new Date();
  state.todos.forEach((t) => {
    if (!t.reminder || t.completed) return;
    // Only alert once: after alert, clear reminder
    const remTime = new Date(t.reminder);
    if (remTime <= now) {
      alert(`Reminder: ${t.title}`);
      t.reminder = null;
    }
  });
  saveState();
}

// ---- Init ----

document.addEventListener("DOMContentLoaded", () => {
  loadState();

  // Ensure at least one list exists
  if (!state.lists || state.lists.length === 0) {
    const defaultList = {
      id: generateId(),
      name: "Personal",
      color: "#22c55e",
      icon: "🏠",
      archived: false,
    };
    state.lists.push(defaultList);
    currentView = { type: "list", id: defaultList.id };
  } else {
    if (!currentView.id) {
      currentView = { type: "list", id: state.lists[0].id };
    }
  }

  // Sidebar actions
  document.getElementById("addListBtn").addEventListener("click", handleAddList);
  document
    .getElementById("renameListBtn")
    .addEventListener("click", handleRenameList);
  document
    .getElementById("listIconBtn")
    .addEventListener("click", handleSetListIcon);
  document
    .getElementById("listColorBtn")
    .addEventListener("click", handleSetListColor);
  document
    .getElementById("archiveListBtn")
    .addEventListener("click", handleArchiveList);
  document
    .getElementById("deleteListBtn")
    .addEventListener("click", handleDeleteList);

  document
    .getElementById("showArchivedToggle")
    .addEventListener("change", (e) => {
      state.showArchived = e.target.checked;
      saveState();
      renderAll();
    });
  document.getElementById("showArchivedToggle").checked = state.showArchived;

  // New todo form
  document
    .getElementById("newTodoForm")
    .addEventListener("submit", handleNewTodoSubmit);

  // Bulk
  document
    .getElementById("bulkSelectAllBtn")
    .addEventListener("click", handleBulkSelectAll);
  document
    .getElementById("bulkClearBtn")
    .addEventListener("click", handleBulkClear);
  document
    .getElementById("bulkCompleteBtn")
    .addEventListener("click", () => handleBulkComplete(true));
  document
    .getElementById("bulkUncompleteBtn")
    .addEventListener("click", () => handleBulkComplete(false));
  document
    .getElementById("bulkDeleteBtn")
    .addEventListener("click", handleBulkDelete);
  document
    .getElementById("bulkMoveSelect")
    .addEventListener("change", handleBulkMove);
  document
    .getElementById("bulkPrioritySelect")
    .addEventListener("change", handleBulkPriority);

  // Export / Import
  document.getElementById("exportBtn").addEventListener("click", handleExport);
  document
    .getElementById("importInput")
    .addEventListener("change", handleImport);

  // Reminder interval: check every 60 seconds
  setInterval(checkReminders, 60000);

  renderAll();
});
