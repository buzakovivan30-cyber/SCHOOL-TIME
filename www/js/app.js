const DAYS = [
  "Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"
];

const DAY_NAMES = [
  "Воскресенье", "Понедельник", "Вторник",
  "Среда", "Четверг", "Пятница", "Суббота"
];

const STORAGE_KEY = "school_time_schedule";
const SETTINGS_KEY = "school_time_settings";

const defaultSettings = {
  lessonDuration: 40,
  breakDuration: 10
};

let settings = {
  ...defaultSettings,
  ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}")
};

let schedule = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");

let selectedDay = new Date().getDay();
let editingId = null;

const $ = id => document.getElementById(id);

function saveSchedule() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(schedule));
}

function saveSettings() {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

function getLessons(day) {
  return [...(schedule[day] || [])].sort((a, b) =>
    a.start.localeCompare(b.start)
  );
}

function timeToMinutes(time) {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

function formatTime(minutes) {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;

  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function getDateText(date) {
  return date.toLocaleDateString("ru-RU", {
    weekday: "long",
    day: "numeric",
    month: "long"
  });
}

function updateDate() {
  const now = new Date();
  $("dateLabel").textContent =
    getDateText(now).toUpperCase();
}

function renderDays() {
  const container = $("daySelector");
  container.innerHTML = "";

  DAYS.forEach((day, index) => {
    const button = document.createElement("button");
    button.className = "day-button";
    button.textContent = day;

    if (index === selectedDay) button.classList.add("active");
    if (index === new Date().getDay()) button.classList.add("today");

    button.addEventListener("click", () => {
      selectedDay = index;
      renderDays();
      renderLessons();
    });

    container.appendChild(button);
  });
}

function renderLessons() {
  const container = $("lessonList");
  const lessons = getLessons(selectedDay);

  container.innerHTML = "";

  if (!lessons.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent =
      "Здесь пока нет уроков. Нажми «Добавить», чтобы создать расписание.";
    container.appendChild(empty);
    return;
  }

  lessons.forEach((lesson, index) => {
    const item = document.createElement("div");
    item.className = "lesson-item";

    const start = timeToMinutes(lesson.start);
    const end = start + Number(lesson.duration);

    const number = document.createElement("div");
    number.className = "lesson-number";
    number.textContent = index + 1;

    const details = document.createElement("div");
    details.className = "lesson-details";

    const name = document.createElement("div");
    name.className = "lesson-name";
    name.textContent = lesson.subject;

    const time = document.createElement("div");
    time.className = "lesson-time";
    time.textContent = `${formatTime(start)} — ${formatTime(end)}`;

    details.append(name, time);

    const duration = document.createElement("div");
    duration.className = "lesson-duration";
    duration.textContent = `${lesson.duration} мин`;

    item.append(number, details, duration);

    item.addEventListener("click", () => openEditor(lesson));

    container.appendChild(item);
  });
}

function openEditor(lesson = null) {
  editingId = lesson ? lesson.id : null;

  $("modalTitle").textContent =
    lesson ? "Изменить урок" : "Новый урок";

  $("lessonId").value = lesson ? lesson.id : "";

  $("subjectInput").value =
    lesson ? lesson.subject : "";

  const existingLessons = getLessons(selectedDay);
  const lastLesson = existingLessons[existingLessons.length - 1];

  const suggestedStart = lastLesson
    ? formatTime(
        timeToMinutes(lastLesson.start) +
        Number(lastLesson.duration) +
        settings.breakDuration
      )
    : "08:00";

  $("lessonStart").value =
    lesson ? lesson.start : suggestedStart;

  $("lessonDuration").value =
    lesson ? lesson.duration : settings.lessonDuration;

  $("deleteLesson").hidden = !lesson;

  $("lessonModal").classList.add("open");
}

function closeEditor() {
  $("lessonModal").classList.remove("open");
  $("lessonForm").reset();
  editingId = null;
}

function showToast(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.add("show");

  clearTimeout(showToast.timer);

  showToast.timer = setTimeout(() => {
    toast.classList.remove("show");
  }, 2400);
}

$("addBtn").addEventListener("click", () => openEditor());

$("closeModal").addEventListener("click", closeEditor);

$("lessonModal").addEventListener("click", event => {
  if (event.target === $("lessonModal")) closeEditor();
});

$("lessonForm").addEventListener("submit", event => {
  event.preventDefault();

  const subject = $("subjectInput").value.trim();
  const start = $("lessonStart").value;
  const duration = Number($("lessonDuration").value);

  if (!subject || !start || !Number.isInteger(duration) ||
      duration < 1 || duration > 180) {
    showToast("Проверь введённые данные");
    return;
  }

  const startMinutes = timeToMinutes(start);
  const endMinutes = startMinutes + duration;

  if (endMinutes > 1440) {
    showToast("Урок должен закончиться до полуночи");
    return;
  }

  const lessons = getLessons(selectedDay);

  const conflict = lessons.some(lesson => {
    if (lesson.id === editingId) return false;

    const otherStart = timeToMinutes(lesson.start);
    const otherEnd = otherStart + Number(lesson.duration);

    return startMinutes < otherEnd && endMinutes > otherStart;
  });

  if (conflict) {
    showToast("Время пересекается с другим уроком");
    return;
  }

  if (!schedule[selectedDay]) schedule[selectedDay] = [];

  const lesson = {
    id: editingId || (
      Date.now().toString(36) +
      Math.random().toString(36).slice(2, 7)
    ),
    subject,
    start,
    duration
  };

  if (editingId) {
    schedule[selectedDay] = schedule[selectedDay].map(item =>
      item.id === editingId ? lesson : item
    );
  } else {
    schedule[selectedDay].push(lesson);
  }

  saveSchedule();
  renderLessons();
  closeEditor();
  updateDashboard();

  showToast("Расписание сохранено");
});

$("deleteLesson").addEventListener("click", () => {
  if (!editingId) return;

  if (!confirm("Удалить этот урок?")) return;

  schedule[selectedDay] = getLessons(selectedDay)
    .filter(lesson => lesson.id !== editingId);

  saveSchedule();
  closeEditor();
  renderLessons();
  updateDashboard();

  showToast("Урок удалён");
});

$("settingsBtn").addEventListener("click", () => {
  const value = prompt(
    "Продолжительность перемены в минутах:",
    settings.breakDuration
  );

  if (value === null) return;

  const minutes = Number(value);

  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 60) {
    showToast("Укажи число от 1 до 60");
    return;
  }

  settings.breakDuration = minutes;
  saveSettings();
  showToast("Настройки сохранены");
});

function updateDashboard() {
  const now = new Date();
  const day = now.getDay();
  const lessons = getLessons(day);

  const currentMinutes =
    now.getHours() * 60 +
    now.getMinutes() +
    now.getSeconds() / 60;

  const currentLesson = lessons.find(lesson => {
    const start = timeToMinutes(lesson.start);
    const end = start + Number(lesson.duration);

    return currentMinutes >= start && currentMinutes < end;
  });

  const nextLesson = lessons.find(lesson =>
    timeToMinutes(lesson.start) > currentMinutes
  );

  let target = null;
  let progress = 0;

  if (currentLesson) {
    const start = timeToMinutes(currentLesson.start);
    const end = start + Number(currentLesson.duration);

    target = end;

    $("statusLabel").textContent = "СЕЙЧАС ИДЁТ УРОК";
    $("nextSubject").textContent = currentLesson.subject;
    $("lessonMeta").textContent = "Текущий урок";
    $("countdownLabel").textContent = "ДО КОНЦА УРОКА";
    $("startTime").textContent = `Начало: ${formatTime(start)}`;
    $("endTime").textContent = `Конец: ${formatTime(end)}`;

    progress = ((currentMinutes - start) / (end - start)) * 100;
  } else if (nextLesson) {
    const start = timeToMinutes(nextLesson.start);
    const end = start + Number(nextLesson.duration);

    target = start;

    $("statusLabel").textContent =
      currentMinutes < start ? "СКОРО НАЧНЁТСЯ" : "СЕЙЧАС ПЕРЕМЕНА";

    $("nextSubject").textContent = nextLesson.subject;
    $("lessonMeta").textContent =
      `${lessons.indexOf(nextLesson) + 1} урок · ${nextLesson.duration} минут`;

    $("countdownLabel").textContent = "ДО НАЧАЛА УРОКА";
    $("startTime").textContent = `Начало: ${formatTime(start)}`;
    $("endTime").textContent = `Конец: ${formatTime(end)}`;
  } else {
    $("statusLabel").textContent = "РАСПИСАНИЕ НА СЕГОДНЯ";
    $("nextSubject").textContent =
      lessons.length ? "Занятия закончились" : "Нет уроков";
    $("lessonMeta").textContent =
      lessons.length ? "Отдыхай! На сегодня всё." : "Добавь уроки в расписание";
    $("countdownLabel").textContent = "ВРЕМЯ ОТДЫХАТЬ";
    $("countdown").textContent = "—";
    $("startTime").textContent = "";
    $("endTime").textContent = "";
    $("progressFill").style.width = "0%";
    return;
  }

  const remaining = Math.max(0, Math.ceil(
    (target - currentMinutes) * 60
  ));

  const hours = Math.floor(remaining / 3600);
  const minutes = Math.floor((remaining % 3600) / 60);
  const seconds = remaining % 60;

  $("countdown").textContent =
    [hours, minutes, seconds]
      .map(value => String(value).padStart(2, "0"))
      .join(":");

  $("progressFill").style.width = `${Math.max(0, Math.min(100, progress))}%`;
}

function init() {
  updateDate();

  renderDays();
  renderLessons();
  updateDashboard();

  setInterval(() => {
    updateDate();

    if (selectedDay === new Date().getDay()) {
      updateDashboard();
    }
  }, 1000);
}

init();



// ===== COPY SCHEDULE: CUSTOM MOBILE DIALOG =====

(() => {
  const dayNames = [
    "Воскресенье", "Понедельник", "Вторник",
    "Среда", "Четверг", "Пятница", "Суббота"
  ];

  const overlay = document.createElement("div");
  overlay.id = "copyScheduleDialog";
  overlay.className = "copy-overlay";
  overlay.hidden = true;

  document.body.appendChild(overlay);

  function closeDialog() {
    overlay.hidden = true;
    overlay.innerHTML = "";
  }

  function copyToDay(targetDay) {
    const sourceLessons = getLessons(selectedDay);

    schedule[targetDay] = sourceLessons.map(lesson => ({
      ...lesson,
      id: Date.now().toString(36) +
        Math.random().toString(36).slice(2, 9)
    }));

    saveSchedule();
    closeDialog();
    showToast("Расписание скопировано на " + dayNames[targetDay]);
  }

  function showDialog() {
    const sourceLessons = getLessons(selectedDay);

    if (!sourceLessons.length) {
      showToast("Сначала добавь уроки в этот день");
      return;
    }

    overlay.hidden = false;

    overlay.innerHTML = `
      <div class="copy-dialog">
        <div class="copy-dialog-header">
          <div>
            <div class="eyebrow">УПРАВЛЕНИЕ</div>
            <h2>Копировать расписание</h2>
          </div>
          <button class="close-button" data-action="close">✕</button>
        </div>

        <p class="copy-description">
          Выбери день, в который нужно скопировать
          ${sourceLessons.length} ${sourceLessons.length === 1 ? "урок" : "уроков"}.
        </p>

        <div class="copy-day-grid">
          ${dayNames.map((name, index) => `
            <button
              class="copy-day-option"
              data-day="${index}"
              ${index === selectedDay ? "disabled" : ""}
            >
              <span>${name}</span>
              <span class="copy-day-arrow">→</span>
            </button>
          `).join("")}
        </div>

        <button class="copy-cancel" data-action="close">
          Отмена
        </button>
      </div>
    `;
  }

  overlay.addEventListener("click", event => {
    const closeButton = event.target.closest('[data-action="close"]');

    if (closeButton || event.target === overlay) {
      closeDialog();
      return;
    }

    const dayButton = event.target.closest("[data-day]");

    if (!dayButton || dayButton.disabled) return;

    const targetDay = Number(dayButton.dataset.day);
    const targetLessons = getLessons(targetDay);

    if (targetLessons.length) {
      overlay.querySelector(".copy-dialog").innerHTML = `
        <div class="copy-dialog-header">
          <div>
            <div class="eyebrow">ПОДТВЕРЖДЕНИЕ</div>
            <h2>Заменить расписание?</h2>
          </div>
          <button class="close-button" data-action="close">✕</button>
        </div>

        <p class="copy-description">
          В ${dayNames[targetDay].toLowerCase()} уже есть
          ${targetLessons.length} уроков.
          Старое расписание будет заменено новым.
        </p>

        <button class="copy-confirm" data-confirm="${targetDay}">
          Заменить расписание
        </button>

        <button class="copy-cancel" data-action="back">
          Назад
        </button>
      `;
      return;
    }

    copyToDay(targetDay);
  });

  overlay.addEventListener("click", event => {
    const confirmButton = event.target.closest("[data-confirm]");
    if (confirmButton) {
      copyToDay(Number(confirmButton.dataset.confirm));
      return;
    }

    const backButton = event.target.closest('[data-action="back"]');
    if (backButton) showDialog();
  });

  $("copyDayBtn").addEventListener("click", showDialog);
})();

// ===== STARTUP AND FIRST LAUNCH INTRO =====

(() => {
  const splash = document.getElementById("splashScreen");
  const intro = document.getElementById("introScreen");
  const continueButton = document.getElementById("introContinue");
  const skipButton = document.getElementById("introSkip");

  const INTRO_KEY = "school_time_intro_completed";

  function finishIntro() {
    localStorage.setItem(INTRO_KEY, "true");
    intro.classList.remove("is-visible");
  }

  continueButton.addEventListener("click", finishIntro);
  skipButton.addEventListener("click", finishIntro);

  setTimeout(() => {
    splash.classList.add("is-hidden");

    if (localStorage.getItem(INTRO_KEY) !== "true") {
      intro.classList.add("is-visible");
    }
  }, 1400);
})();
