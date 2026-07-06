const STORAGE_KEY = "lablog-ai-logs-v1";

const members = [
  { id: "yuki", name: "山田 優希", theme: "実験データ解析" },
  { id: "sato", name: "佐藤 美咲", theme: "関連研究調査" },
  { id: "tanaka", name: "田中 蓮", theme: "プロトタイプ実装" },
  { id: "ito", name: "伊藤 葵", theme: "発表資料作成" },
];

const qs = (selector) => document.querySelector(selector);
const qsa = (selector) => [...document.querySelectorAll(selector)];

const state = {
  activeMember: "yuki",
  logs: loadLogs(),
};

function todayString(offset = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return date.toISOString().slice(0, 10);
}

function loadLogs() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) return [];
  try {
    return JSON.parse(saved);
  } catch {
    return [];
  }
}

function saveLogs() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.logs));
}

function getMember(id = state.activeMember) {
  return members.find((member) => member.id === id) || members[0];
}

function parseDate(value) {
  return new Date(`${value}T00:00:00`);
}

function isSameMonth(dateString, base = new Date()) {
  const date = parseDate(dateString);
  return date.getFullYear() === base.getFullYear() && date.getMonth() === base.getMonth();
}

function daysAgo(dateString, days) {
  const target = parseDate(todayString(-days));
  return parseDate(dateString).getTime() === target.getTime();
}

function currentMemberLogs() {
  return state.logs
    .filter((log) => log.memberId === state.activeMember)
    .sort((a, b) => b.date.localeCompare(a.date));
}

function sumHours(logs) {
  return logs.reduce((sum, log) => sum + Number(log.hours || 0), 0);
}

function formatHours(value) {
  return `${value.toFixed(1)}h`;
}

function weekLogs(memberId = state.activeMember, weekOffset = 0) {
  return state.logs.filter((log) => {
    if (log.memberId !== memberId) return false;
    for (let day = 0; day < 7; day += 1) {
      if (daysAgo(log.date, day + weekOffset * 7)) return true;
    }
    return false;
  });
}

function monthLogs(memberId = state.activeMember) {
  return state.logs.filter((log) => log.memberId === memberId && isSameMonth(log.date));
}

function streak(logs) {
  let count = 0;
  for (let day = 0; day < 60; day += 1) {
    const exists = logs.some((log) => daysAgo(log.date, day));
    if (!exists) break;
    count += 1;
  }
  return count;
}

function inferTheme(logs) {
  const text = logs.map((log) => `${log.summary} ${log.memo}`).join(" ");
  const buckets = [
    { label: "実験", words: ["実験", "データ", "測定", "解析"] },
    { label: "論文調査", words: ["論文", "文献", "調査", "先行研究"] },
    { label: "実装", words: ["実装", "コード", "開発", "プロトタイプ"] },
    { label: "発表準備", words: ["発表", "資料", "スライド", "プレゼン"] },
  ];
  const scored = buckets.map((bucket) => ({
    label: bucket.label,
    score: bucket.words.reduce((total, word) => total + (text.includes(word) ? 1 : 0), 0),
  }));
  scored.sort((a, b) => b.score - a.score);
  return scored[0].score > 0 ? scored[0].label : getMember().theme;
}

function renderMembers() {
  qs("#memberSelect").innerHTML = members
    .map((member) => `<option value="${member.id}">${member.name}</option>`)
    .join("");
  qs("#memberSelect").value = state.activeMember;
}

function renderStats() {
  const logs = currentMemberLogs();
  const todayLogs = logs.filter((log) => log.date === todayString());
  const thisWeek = weekLogs();
  const lastWeek = weekLogs(state.activeMember, 1);
  const thisMonth = monthLogs();
  const weekTotal = sumHours(thisWeek);
  const lastWeekTotal = sumHours(lastWeek);
  const trend =
    lastWeekTotal === 0 ? 0 : Math.round(((weekTotal - lastWeekTotal) / lastWeekTotal) * 100);

  qs("#todayHours").textContent = formatHours(sumHours(todayLogs));
  qs("#todayLabel").textContent = todayLogs.length ? "今日のログあり" : "未入力";
  qs("#weekHours").textContent = formatHours(weekTotal);
  qs("#weekTrend").textContent = `前週比 ${trend >= 0 ? "+" : ""}${trend}%`;
  qs("#monthHours").textContent = formatHours(sumHours(thisMonth));
  qs("#monthMainTheme").textContent = inferTheme(thisMonth);
  qs("#streakDays").textContent = `${streak(logs)}日`;
}

function renderChart() {
  const days = [...Array(7)].map((_, index) => {
    const offset = 6 - index;
    const date = todayString(-offset);
    const total = sumHours(currentMemberLogs().filter((log) => log.date === date));
    return { date, total };
  });
  const max = Math.max(...days.map((day) => day.total), 8);
  qs("#chartTotal").textContent = `合計 ${formatHours(sumHours(days.map((day) => ({ hours: day.total }))))}`;
  qs("#weeklyChart").innerHTML = days
    .map((day) => {
      const date = parseDate(day.date);
      const label = `${date.getMonth() + 1}/${date.getDate()}`;
      return `
        <div class="chart-day">
          <div class="chart-track"><div class="chart-fill" style="height:${(day.total / max) * 100}%"></div></div>
          <strong>${formatHours(day.total)}</strong>
          <span>${label}</span>
        </div>
      `;
    })
    .join("");
}

function renderRecentLogs() {
  const logs = currentMemberLogs().slice(0, 5);
  qs("#recentLogs").innerHTML =
    logs.length === 0
      ? `<p class="ai-comment">まだ研究ログがありません。</p>`
      : logs
          .map(
            (log) => `
              <article class="log-item">
                <header><span>${log.date}</span><span>${formatHours(Number(log.hours))}</span></header>
                <strong>${escapeHtml(log.summary)}</strong>
                <p>${escapeHtml(log.memo || "メモなし")}</p>
              </article>
            `,
          )
          .join("");
}

function makeAiComment() {
  const logs = currentMemberLogs();
  const thisWeek = weekLogs();
  const lastWeek = weekLogs(state.activeMember, 1);
  const weekTotal = sumHours(thisWeek);
  const lastWeekTotal = sumHours(lastWeek);
  const theme = inferTheme(thisWeek);

  if (logs.length === 0) {
    return "研究ログを入力すると、活動傾向に合わせたコメントが表示されます。";
  }
  if (lastWeekTotal > 0 && weekTotal >= lastWeekTotal * 1.2) {
    return `今週は研究時間が先週より20%以上増えています。${theme}を中心に良いペースで進んでいます。`;
  }
  if (weekTotal < 8) {
    return `今週の記録はまだ少なめです。短いログでも残すと、研究の流れを後から振り返りやすくなります。`;
  }
  return `${theme}への取り組みが続いています。次回は成果、詰まった点、次の一手を分けて記録すると月間レポートが作りやすくなります。`;
}

function renderReports() {
  const logs = currentMemberLogs();
  const latest = logs[0];
  if (!latest) {
    qs("#dailyReport").textContent = "ログを保存すると日報が生成されます。";
    qs("#monthlyReport").textContent = "今月のログがたまると月間レポートが生成されます。";
    return;
  }

  const month = monthLogs();
  const total = sumHours(month);
  const theme = inferTheme(month);
  qs("#dailyReport").textContent =
    `本日は${latest.summary}を中心に進めました。\n研究時間は${formatHours(Number(latest.hours))}です。${latest.memo ? `\nメモ: ${latest.memo}` : ""}`;
  qs("#monthlyReport").textContent =
    `今月の総研究時間は${formatHours(total)}です。\n最も取り組んだテーマは「${theme}」です。\n${makeAiComment()}`;
}

function renderRanking() {
  const rows = members
    .map((member) => ({
      member,
      total: sumHours(monthLogs(member.id)),
      streak: streak(state.logs.filter((log) => log.memberId === member.id)),
    }))
    .sort((a, b) => b.total - a.total);

  qs("#rankingList").innerHTML = rows
    .map(
      (row, index) => `
        <article class="rank-row">
          <span class="rank-number">${index + 1}</span>
          <div>
            <strong>${row.member.name}</strong>
            <span>${row.member.theme} / 継続 ${row.streak}日</span>
          </div>
          <span class="rank-hours">${formatHours(row.total)}</span>
        </article>
      `,
    )
    .join("");
}

function renderAll() {
  renderMembers();
  renderStats();
  renderChart();
  renderRecentLogs();
  qs("#aiComment").textContent = makeAiComment();
  renderReports();
  renderRanking();
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function switchView(viewName) {
  qsa(".nav-button").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === viewName);
  });
  qsa(".view").forEach((view) => view.classList.remove("active"));
  qs(`#${viewName}View`).classList.add("active");
}

function addLog(log) {
  const existingIndex = state.logs.findIndex(
    (item) => item.memberId === log.memberId && item.date === log.date,
  );
  if (existingIndex >= 0) {
    state.logs[existingIndex] = log;
  } else {
    state.logs.push(log);
  }
  saveLogs();
  renderAll();
}

function seedData() {
  const summaries = [
    "実験データ整理、論文調査",
    "関連研究の読み込み、仮説整理",
    "プロトタイプ実装、動作確認",
    "発表資料作成、結果の図表化",
    "実験条件の見直し、メモ整理",
  ];
  const memos = [
    "次回は結果を整理して共有する",
    "相談したい点をミーティングで確認する",
    "明日は実装と検証を進める",
    "論文メモをもう少し詳しく残す",
    "",
  ];

  state.logs = state.logs.filter((log) => !log.sample);

  members.forEach((member) => {
    const activeDays = 5 + Math.floor(Math.random() * 9);
    const baseHours = 2.5 + Math.random() * 4.5;
    const selectedDays = new Set();

    while (selectedDays.size < activeDays) {
      selectedDays.add(Math.floor(Math.random() * 18));
    }

    [...selectedDays].forEach((day) => {
      const hourVariation = (Math.random() - 0.35) * 2.5;
      const hours = Math.max(1, Math.min(9.5, baseHours + hourVariation));
      const startHour = 9 + Math.floor(Math.random() * 4);
      const endHour = Math.min(22, startHour + Math.ceil(hours) + Math.floor(Math.random() * 2));
      const summary = summaries[Math.floor(Math.random() * summaries.length)];
      const memo = memos[Math.floor(Math.random() * memos.length)];

      state.logs.push({
        memberId: member.id,
        date: todayString(-day),
        start: `${String(startHour).padStart(2, "0")}:00`,
        end: `${String(endHour).padStart(2, "0")}:00`,
        hours: Math.round(hours * 2) / 2,
        summary,
        memo,
        sample: true,
      });
    });
  });
  saveLogs();
  renderAll();
  switchView("ranking");
}

function setupEvents() {
  qsa(".nav-button").forEach((button) => {
    button.addEventListener("click", () => switchView(button.dataset.view));
  });

  qs("#memberSelect").addEventListener("change", (event) => {
    state.activeMember = event.target.value;
    renderAll();
  });

  qs("#logDate").value = todayString();

  qs("#logForm").addEventListener("submit", (event) => {
    event.preventDefault();
    addLog({
      memberId: state.activeMember,
      date: qs("#logDate").value,
      start: qs("#startTime").value,
      end: qs("#endTime").value,
      hours: Number(qs("#researchHours").value),
      summary: qs("#workSummary").value.trim(),
      memo: qs("#memo").value.trim(),
    });
    qs("#workSummary").value = "";
    qs("#memo").value = "";
    switchView("dashboard");
  });

  qs("#seedButton").addEventListener("click", () => {
    seedData();
  });

  qs("#clearLogsButton").addEventListener("click", () => {
    if (!confirm("保存済みの研究ログをすべて削除しますか？")) return;
    state.logs = [];
    saveLogs();
    renderAll();
  });

  qs("#copyReportButton").addEventListener("click", async () => {
    const text = `AI日報\n${qs("#dailyReport").textContent}\n\nAI月間レポート\n${qs("#monthlyReport").textContent}`;
    try {
      await navigator.clipboard.writeText(text);
      qs("#copyReportButton").textContent = "コピー済み";
      setTimeout(() => {
        qs("#copyReportButton").textContent = "コピー";
      }, 1200);
    } catch {
      alert(text);
    }
  });
}

setupEvents();
renderAll();
