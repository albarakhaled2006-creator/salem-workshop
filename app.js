const SERVICES = ["تغيير زيت وفلاتر", "فحص كمبيوتر", "صيانة فرامل", "ميزان إطارات", "تكييف السيارة", "كهرباء عامة"];
const TIMES = ["08:00", "09:00", "10:00", "11:00", "12:00", "16:00", "17:00", "18:00", "19:00", "20:00"];
const DAYS_AHEAD = 14;
const FRIDAY = 5;

const longDay = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { weekday: "long", day: "numeric", month: "long" });

const bookingStore = {
  key: "salemWorkshop.bookings",
  all() {
    try {
      const list = JSON.parse(localStorage.getItem(this.key) || "[]");
      return Array.isArray(list) ? list : [];
    } catch (error) {
      return [];
    }
  },
  save(list) {
    try {
      localStorage.setItem(this.key, JSON.stringify(list));
      return true;
    } catch (error) {
      return false;
    }
  },
  add(booking) {
    return this.save([...this.all(), booking]);
  },
  remove(id) {
    this.save(this.all().filter((booking) => booking.id !== id));
  }
};

const bookingForm = document.querySelector("#bookingForm");
const bookingList = document.querySelector("#bookingList");
const successMessage = document.querySelector("#successMessage");
const fields = bookingForm.elements;
let cancelRequest = null;

const twoDigits = (value) => String(value).padStart(2, "0");
const dayKey = (date) => `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}`;

function dayLabel(key) {
  const [year, month, day] = key.split("-").map(Number);
  return longDay.format(new Date(year, month - 1, day));
}

function timeLabel(time) {
  const hour = Number(time.slice(0, 2));
  return `${hour % 12 || 12}:${time.slice(3)} ${hour < 12 ? "ص" : "م"}`;
}

function openTimes(key) {
  const now = new Date();
  if (key !== dayKey(now)) return TIMES;
  const current = `${twoDigits(now.getHours())}:${twoDigits(now.getMinutes())}`;
  return TIMES.filter((time) => time > current);
}

function setOptions(select, placeholder, items) {
  const previous = select.value;
  select.replaceChildren(new Option(placeholder, ""), ...items.map(([value, label]) => new Option(label, value)));
  select.value = items.some(([value]) => value === previous) ? previous : "";
}

function upcomingDays() {
  const days = [];
  const date = new Date();
  for (let offset = 0; offset < DAYS_AHEAD; offset++) {
    const key = dayKey(date);
    if (date.getDay() !== FRIDAY && openTimes(key).length) days.push([key, dayLabel(key)]);
    date.setDate(date.getDate() + 1);
  }
  return days;
}

function refreshTimes() {
  const times = fields.day.value ? openTimes(fields.day.value) : TIMES;
  setOptions(fields.time, "اختر الوقت", times.map((time) => [time, timeLabel(time)]));
}

function normalizeMobile(value) {
  return value
    .replace(/[٠-٩]/g, (digit) => "٠١٢٣٤٥٦٧٨٩".indexOf(digit))
    .replace(/[\s-]/g, "");
}

const rules = {
  customer: (value) => (value.length >= 2 ? "" : "اكتب اسمك."),
  mobile: (value) => (/^05\d{8}$/.test(normalizeMobile(value)) ? "" : "رقم الجوال من 10 أرقام ويبدأ بـ 05."),
  car: (value) => (value.length >= 2 ? "" : "اكتب نوع السيارة."),
  service: (value) => (value ? "" : "اختر نوع الخدمة."),
  day: (value) => (value ? "" : "اختر اليوم."),
  time: (value, day) => {
    if (!value) return "اختر الوقت.";
    return !day || openTimes(day).includes(value) ? "" : "هذا الوقت مضى، اختر وقتاً آخر.";
  }
};

function markField(name, message) {
  const input = fields[name];
  input.setAttribute("aria-invalid", message ? "true" : "false");
  input.parentElement.querySelector(".field-error").textContent = message;
}

function validate() {
  let firstInvalid = null;
  Object.entries(rules).forEach(([name, rule]) => {
    const message = rule(fields[name].value.trim(), fields.day.value);
    markField(name, message);
    if (message && !firstInvalid) firstInvalid = fields[name];
  });
  if (firstInvalid) firstInvalid.focus();
  return !firstInvalid;
}

function line(text) {
  const paragraph = document.createElement("p");
  paragraph.textContent = text;
  return paragraph;
}

function button(label, secondary, onClick) {
  const node = document.createElement("button");
  node.type = "button";
  node.className = `button button-small${secondary ? " button-secondary" : ""}`;
  node.textContent = label;
  node.addEventListener("click", onClick);
  return node;
}

function bookingItem(booking) {
  const item = document.createElement("li");
  const info = document.createElement("div");
  info.className = "booking-info";

  const title = document.createElement("strong");
  title.textContent = `${booking.service} - ${booking.car}`;
  info.append(
    title,
    line(`${dayLabel(booking.day)}، الساعة ${timeLabel(booking.time)}`),
    line(`${booking.customer} - ${booking.mobile}`)
  );
  if (booking.notes) info.append(line(`ملاحظات: ${booking.notes}`));

  const buttons = document.createElement("div");
  buttons.className = "booking-buttons";
  if (cancelRequest === booking.id) {
    const question = document.createElement("span");
    question.textContent = "تأكيد إلغاء الحجز؟";
    buttons.append(
      question,
      button("نعم، ألغ الحجز", true, () => {
        bookingStore.remove(booking.id);
        cancelRequest = null;
        successMessage.hidden = true;
        renderBookings();
      }),
      button("تراجع", false, () => {
        cancelRequest = null;
        renderBookings();
      })
    );
  } else {
    buttons.append(button("إلغاء الحجز", true, () => {
      cancelRequest = booking.id;
      renderBookings();
    }));
  }

  item.append(info, buttons);
  return item;
}

function renderBookings() {
  const bookings = bookingStore.all().sort((a, b) => `${a.day} ${a.time}`.localeCompare(`${b.day} ${b.time}`));
  if (!bookings.length) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = "لا توجد حجوزات مسجلة.";
    bookingList.replaceChildren(empty);
    return;
  }
  bookingList.replaceChildren(...bookings.map(bookingItem));
}

bookingForm.addEventListener("submit", (event) => {
  event.preventDefault();
  successMessage.hidden = true;
  if (!validate()) return;

  const booking = {
    id: Date.now().toString(36),
    customer: fields.customer.value.trim(),
    mobile: normalizeMobile(fields.mobile.value),
    car: fields.car.value.trim(),
    service: fields.service.value,
    day: fields.day.value,
    time: fields.time.value,
    notes: fields.notes.value.trim()
  };

  const taken = bookingStore.all().some((other) => other.day === booking.day && other.time === booking.time);
  if (taken) {
    markField("time", "لديك حجز في نفس اليوم والوقت.");
    return;
  }

  if (!bookingStore.add(booking)) {
    successMessage.textContent = "تعذر حفظ الحجز في هذا المتصفح.";
  } else {
    successMessage.textContent = `تم تسجيل حجزك يوم ${dayLabel(booking.day)} الساعة ${timeLabel(booking.time)}. تجده في قائمة حجوزاتي.`;
    bookingForm.reset();
    refreshTimes();
    renderBookings();
  }
  successMessage.hidden = false;
  successMessage.scrollIntoView({ block: "center" });
});

fields.day.addEventListener("change", refreshTimes);

setOptions(fields.service, "اختر الخدمة", SERVICES.map((name) => [name, name]));
setOptions(fields.day, "اختر اليوم", upcomingDays());
refreshTimes();
renderBookings();
