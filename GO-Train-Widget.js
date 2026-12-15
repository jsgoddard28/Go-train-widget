// GO Train Widget — replace the contents of your existing Scriptable script.
const feedURL = "https://raw.githubusercontent.com/jsgoddard28/Go-train-widget/main/schedule.json";
const goURL = "https://www.gotransit.com/en/see-schedules";
const textHomeURL = "shortcuts://run-shortcut?name=" + encodeURIComponent("GO Train Home");
function toronto(now) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto", year: "numeric", month: "2-digit",
    day: "2-digit", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(now).map(x => [x.type, x.value]));
  return {date: p.year + "-" + p.month + "-" + p.day, day: p.weekday,
          minute: Number(p.hour) * 60 + Number(p.minute)};
}
function minutes(t) { return Number(t.slice(0, 2)) * 60 + Number(t.slice(3)); }
function nextTwo(times, minute) {
  return [...new Set(times.filter(t => typeof t === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t)))]
    .sort().filter(t => minutes(t) > minute).slice(0, 2);
}
function displayTime(t) {
  const h = Number(t.slice(0, 2));
  return (h % 12 || 12) + t.slice(2) + (h < 12 ? " am" : " pm");
}
function text(parent, value, size, weight, color) {
  const t = parent.addText(value);
  t.font = weight === "bold" ? Font.boldSystemFont(size) : Font.systemFont(size);
  t.textColor = color;
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.65;
  return t;
}
async function makeWidget() {
  const now = new Date();
  const local = toronto(now);
  const w = new ListWidget();
  w.setPadding(10, 10, 10, 10);
  w.backgroundColor = new Color("#122235");
  w.url = goURL;
  const main = new Color("#FFFFFF"), secondary = new Color("#CBD5E1");
  if (!["Mon", "Tue", "Wed", "Thu"].includes(local.day)) {
    w.addSpacer();
    text(w, "not necessary", 15, "bold", main).centerAlignText();
    w.addSpacer();
    w.refreshAfterDate = new Date(now.getTime() + 30 * 60000);
    return w;
  }
  const fm = FileManager.local();
  const cache = fm.joinPath(fm.cacheDirectory(), "go-dual-schedule-v1.json");
  let daily = null;
  function forToday(feed) {
    const day = feed && feed.version === 1 && feed.days && feed.days[local.date];
    return day && Array.isArray(day.eastbound) && Array.isArray(day.westbound) ? day : null;
  }
  try {
    const req = new Request(feedURL + "?v=" + Math.floor(now.getTime() / 60000));
    req.timeoutInterval = 6;
    const feed = await req.loadJSON();
    daily = forToday(feed);
    if (daily) fm.writeString(cache, JSON.stringify(feed));
  } catch (_) {}
  if (!daily) {
    try { if (fm.fileExists(cache)) daily = forToday(JSON.parse(fm.readString(cache))); } catch (_) {}
  }
  text(w, "NEXT GO TRAINS · SCHEDULED", 10, "bold", secondary);
  w.addSpacer(6);
  let refresh = 5;
  for (const [label, key] of [["Pickering → Union", "westbound"], ["Union → Pickering", "eastbound"]]) {
    text(w, label, 11, "bold", secondary);
    const upcoming = daily ? nextTwo(daily[key], local.minute) : [];
    if (upcoming.length) refresh = Math.min(refresh, minutes(upcoming[0]) - local.minute);
    text(w, daily ? (upcoming.map(displayTime).join("  ·  ") || "No more today") : "No verified times", 13, "bold", main);
    w.addSpacer(6);
  }
  const largeEnough = !config.runsInWidget || ["medium", "large", "extraLarge", "extraLargePortrait"].includes(config.widgetFamily);
  if (largeEnough) {
    const button = w.addStack();
    button.layoutHorizontally();
    button.centerAlignContent();
    button.setPadding(8, 12, 8, 12);
    button.cornerRadius = 9;
    button.backgroundColor = new Color("#67E8A5");
    button.url = textHomeURL;
    button.addSpacer();
    text(button, "Text home", 14, "bold", new Color("#102235"));
    button.addSpacer();
  } else if (config.widgetFamily === "small") {
    w.url = textHomeURL;
    text(w, "Tap widget to text home", 10, "bold", new Color("#67E8A5"));
  } else {
    text(w, "Scheduled · tap for GO", 8, "regular", secondary);
  }
  w.refreshAfterDate = new Date(now.getTime() + Math.max(1, refresh) * 60000);
  return w;
}
const widget = await makeWidget();
if (config.runsInWidget) Script.setWidget(widget);
else await widget.presentMedium();
Script.complete();
