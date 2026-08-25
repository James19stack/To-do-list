// ---------- constants ----------
const STORAGE_KEY = "dailyLedgerTasks";
const THEME_KEY = "dailyLedgerTheme";
const MAX_LENGTH = 120;

// ---------- DOM references ----------
const taskForm = document.getElementById("taskForm");
const taskInput = document.getElementById("taskInput");
const charCounter = document.getElementById("charCounter");
const taskList = document.getElementById("taskList");
const emptyState = document.getElementById("emptyState");
const taskCounter = document.getElementById("taskCounter");
const clearCompletedBtn = document.getElementById("clearCompleted");
const filterButtons = document.querySelectorAll(".filter-btn");
const searchInput = document.getElementById("searchInput");
const themeToggle = document.getElementById("themeToggle");

// ---------- state ----------
// All app state lives in these four variables. Every user action mutates
// one of them and then calls render(), which rebuilds the visible list
// from scratch — a simple one-way data flow (state -> render -> DOM).
let tasks = loadTasks();          
let currentFilter = "all";       
let searchQuery = "";             
let editingId = null;             


// PERSISTENCE
// Read the saved task list from localStorage on page load.
// Wrapped in try/catch because localStorage can throw (e.g. private
// browsing mode, corrupted/invalid JSON) and that shouldn't crash the app.
function loadTasks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (err) {
    console.error("Could not read tasks from localStorage:", err);
    return [];
  }
}

// Persist the current in-memory `tasks` array to localStorage.
// Called after every add/edit/delete/toggle so a refresh never loses data.
function saveTasks() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  } catch (err) {
    console.error("Could not save tasks to localStorage:", err);
  }
}

// TASK OPERATIONS
// Create and store a new task from raw input text.
function addTask(text) {
  const trimmed = text.trim();
  if (trimmed === "") return; 

  const newTask = {
    // Cheap unique id: current timestamp in base36 + a few random base36
    // characters, so no two tasks collide even if added in the same tick.
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    text: trimmed,
    completed: false,
    createdAt: new Date().toISOString(),
  };

  tasks.push(newTask);
  saveTasks();
  render();
}

// Flip a single task's completed state. Uses map() to build a new array
// rather than mutating the found task directly (keeps the update immutable).
function toggleComplete(id) {
  tasks = tasks.map((task) =>
    task.id === id ? { ...task, completed: !task.completed } : task
  );
  saveTasks();
  render();
}

// Remove one task, after the user confirms via the browser's confirm() dialog.
function deleteTask(id) {
  const task = tasks.find((t) => t.id === id); // find() locates the task to name it in the prompt
  if (!task) return;

  const confirmed = confirm(`Delete "${task.text}"? This can't be undone.`);
  if (!confirmed) return;

  tasks = tasks.filter((t) => t.id !== id); // filter() drops it from the array
  saveTasks();
  render();
}

// Save the edited text for a task and exit edit mode. Called on Enter
// or when the edit input loses focus (blur).
function editTaskText(id, newText) {
  const trimmed = newText.trim();
  if (trimmed === "") {
    
    editingId = null;
    render();
    return;
  }
  tasks = tasks.map((task) =>
    task.id === id ? { ...task, text: trimmed } : task
  );
  editingId = null;
  saveTasks();
  render();
}

// Bulk-remove every completed task, after a confirmation prompt.
function clearCompleted() {
  const completedCount = tasks.filter((t) => t.completed).length;
  if (completedCount === 0) return; 

  const confirmed = confirm(
    `Clear ${completedCount} completed ${completedCount === 1 ? "entry" : "entries"}?`
  );
  if (!confirmed) return;

  tasks = tasks.filter((task) => !task.completed); // keep only the still-active tasks
  saveTasks();
  render();
}


// FILTERING / SEARCH
// Derives the list of tasks that should actually be shown right now,
// by combining the current filter (All/Active/Completed) with the
// current search query. Never mutates `tasks` itself — just returns a
// filtered view of it, recomputed on every render.
function getVisibleTasks() {
  let visible = tasks;

  if (currentFilter === "active") {
    visible = visible.filter((t) => !t.completed);
  } else if (currentFilter === "completed") {
    visible = visible.filter((t) => t.completed);
  }

  if (searchQuery.trim() !== "") {
    const q = searchQuery.trim().toLowerCase();
    visible = visible.filter((t) => t.text.toLowerCase().includes(q));
  }

  return visible;
}

// Switches the active filter tab and re-renders. Updates the "is-active"
// styling and aria-selected on every button (not just the clicked one),
// since exactly one tab should ever be selected at a time.
function setFilter(filter) {
  currentFilter = filter;
  filterButtons.forEach((btn) => {
    const isActive = btn.dataset.filter === filter;
    btn.classList.toggle("is-active", isActive);
    btn.setAttribute("aria-selected", String(isActive));
  });
  render();
}


// RENDERING

function formatDate(isoString) {
  const date = new Date(isoString);
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

// Rebuilds the entire <ul id="taskList"> from the current state.
// This is a "re-render everything" approach rather than fine-grained DOM
// patching — simple to reason about and plenty fast for a to-do list.
function renderTasks() {
  const visibleTasks = getVisibleTasks();
  taskList.innerHTML = ""; // clear previous render before rebuilding

  visibleTasks.forEach((task) => {
    const li = document.createElement("li");
    li.className = "task-row" + (task.completed ? " is-completed" : "");
    li.dataset.id = task.id;

    // checkbox
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.className = "task-check";
    checkbox.checked = task.completed;
    checkbox.setAttribute("aria-label", `Mark "${task.text}" as ${task.completed ? "active" : "complete"}`);
    checkbox.addEventListener("change", () => toggleComplete(task.id));

    // body (text or edit input)
    // If this task is the one currently being edited, render a text
    // <input> instead of the static <p> — that's the whole "edit mode".
    const body = document.createElement("div");
    body.className = "task-body";

    if (editingId === task.id) {
      const editInput = document.createElement("input");
      editInput.type = "text";
      editInput.className = "task-edit-input";
      editInput.value = task.text;
      editInput.maxLength = MAX_LENGTH;

      editInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          editTaskText(task.id, editInput.value);
        } else if (e.key === "Escape") {
          editingId = null;
          render();
        }
      });
      editInput.addEventListener("blur", () => {
        editTaskText(task.id, editInput.value);
      });

      body.appendChild(editInput);
      requestAnimationFrame(() => {
        editInput.focus();
        editInput.setSelectionRange(editInput.value.length, editInput.value.length);
      });
    } else {
      const textEl = document.createElement("p");
      textEl.className = "task-text";
      textEl.textContent = task.text;
      textEl.title = "Click to edit";
      textEl.addEventListener("click", () => {
        editingId = task.id;
        render();
      });

      const metaEl = document.createElement("p");
      metaEl.className = "task-meta";
      metaEl.textContent = `Entered ${formatDate(task.createdAt)}`;

      body.appendChild(textEl);
      body.appendChild(metaEl);
    }

    // completion stamp
    const stamp = document.createElement("span");
    stamp.className = "done-stamp";
    stamp.textContent = "✓ done";

    // actions
    const actions = document.createElement("div");
    actions.className = "task-actions";

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "icon-btn";
    editBtn.textContent = "Edit";
    editBtn.addEventListener("click", () => {
      editingId = task.id;
      render();
    });

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "icon-btn danger";
    deleteBtn.textContent = "Delete";
    deleteBtn.addEventListener("click", () => deleteTask(task.id));

    actions.appendChild(editBtn);
    actions.appendChild(deleteBtn);

    li.appendChild(checkbox);
    li.appendChild(body);
    li.appendChild(stamp);
    li.appendChild(actions);

    taskList.appendChild(li);
  });
  emptyState.hidden = visibleTasks.length !== 0;
  if (visibleTasks.length === 0) {
    emptyState.textContent =
      tasks.length === 0
        ? "The page is blank. Add your first entry above."
        : "No entries match this view.";
  }
}

// Updates the "N tasks remaining" footer text and enables/disables the
// Clear Completed button based on whether there's anything to clear.
function renderCounter() {
  const remaining = tasks.filter((t) => !t.completed).length;
  taskCounter.textContent = `${remaining} ${remaining === 1 ? "task" : "tasks"} remaining`;

  const hasCompleted = tasks.some((t) => t.completed);
  clearCompletedBtn.disabled = !hasCompleted;
}

// Single entry point for refreshing the UI after any state change.
function render() {
  renderTasks();
  renderCounter();
}


// THEME
// Sets the data-theme attribute on <html> (which style.css keys its dark
// mode overrides off of) and swaps the toggle button's icon to match.
function applyTheme(theme) {
  if (theme === "dark") {
    document.documentElement.setAttribute("data-theme", "dark");
    themeToggle.querySelector(".theme-icon").textContent = "☀";
  } else {
    document.documentElement.removeAttribute("data-theme");
    themeToggle.querySelector(".theme-icon").textContent = "☾";
  }
}

// Decides which theme to start with: a previously saved choice wins,
// otherwise fall back to the operating system's light/dark preference.
function initTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const theme = saved || (prefersDark ? "dark" : "light");
  applyTheme(theme);
}

// Flips light <-> dark and remembers the choice for next visit.
function toggleTheme() {
  const isDark = document.documentElement.getAttribute("data-theme") === "dark";
  const next = isDark ? "light" : "dark";
  applyTheme(next);
  localStorage.setItem(THEME_KEY, next);
}

taskForm.addEventListener("submit", (e) => {
  e.preventDefault(); 
  addTask(taskInput.value);
  taskInput.value = "";
  updateCharCounter();
  taskInput.focus();
});

taskInput.addEventListener("input", updateCharCounter);

function updateCharCounter() {
  const length = taskInput.value.length;
  charCounter.textContent = `${length} / ${MAX_LENGTH}`;
  charCounter.classList.toggle("is-near-limit", length >= MAX_LENGTH - 10);
}

filterButtons.forEach((btn) => {
  btn.addEventListener("click", () => setFilter(btn.dataset.filter));
});

// Live search — re-renders on every keystroke, no submit needed
searchInput.addEventListener("input", (e) => {
  searchQuery = e.target.value;
  render();
});

clearCompletedBtn.addEventListener("click", clearCompleted);

themeToggle.addEventListener("click", toggleTheme);

// Global Escape cancels an in-progress edit even if focus moved elsewhere
// (the per-input Escape handler in renderTasks() covers the common case
// where focus is still inside the edit field; this is a backstop).
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && editingId !== null) {
    editingId = null;
    render();
  }
});

// INIT — runs once when the page loads
initTheme(); 
render();    