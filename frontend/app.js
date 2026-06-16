const API_BASE = "http://localhost:4100/api";
const TOKEN_KEY = "rw_marina_token";
const USER_KEY = "rw_marina_user";

const stateLabel = {
  available: "可预约",
  occupied: "已占用",
  maintenance: "维护中",
  pending: "待审批",
  approved: "已通过",
  rejected: "已驳回",
  cancelled: "已取消",
  reported: "已报修",
  processing: "处理中",
  done: "已完成",
  normal: "普通",
  important: "重要",
  urgent: "紧急"
};

const ROLE = {
  ADMIN: "admin",
  WORKER: "worker"
};

let berths = [];
let currentUser = null;
let toastTimer = null;

function $(selector) {
  return document.querySelector(selector);
}

function $$(selector) {
  return document.querySelectorAll(selector);
}

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
}

function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}

function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function setStoredUser(user) {
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

function clearStoredUser() {
  localStorage.removeItem(USER_KEY);
}

async function request(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  const token = getToken();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers
  });
  if (response.status === 401) {
    clearToken();
    clearStoredUser();
    currentUser = null;
    showLogin();
    throw new Error("登录已过期，请重新登录");
  }
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || "请求失败");
  }
  return data;
}

function tag(status) {
  return `<span class="tag ${status}">${stateLabel[status] || status}</span>`;
}

function isAdmin() {
  return currentUser && currentUser.role === ROLE.ADMIN;
}

function applyRoleVisibility() {
  const adminOnly = $$(".admin-only");
  adminOnly.forEach((el) => {
    if (isAdmin()) {
      el.classList.remove("hidden");
    } else {
      el.classList.add("hidden");
    }
  });
}

function showLogin() {
  $("#loginOverlay").classList.remove("hidden");
  $("#appRoot").classList.add("hidden");
}

function showApp() {
  $("#loginOverlay").classList.add("hidden");
  $("#appRoot").classList.remove("hidden");
  if (currentUser) {
    $("#userName").textContent = currentUser.name;
    $("#userRole").textContent = currentUser.roleLabel;
    $("#userAvatar").textContent = currentUser.name.charAt(0);
  }
  applyRoleVisibility();
}

async function handleLogin(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const username = form.username.value.trim();
  const password = form.password.value;
  try {
    const result = await request("/login", {
      method: "POST",
      body: JSON.stringify({ username, password })
    });
    currentUser = result.user;
    setToken(result.token);
    setStoredUser(result.user);
    form.reset();
    showApp();
    await loadData();
    showToast(`欢迎回来，${currentUser.name}`);
  } catch (error) {
    showToast(error.message);
  }
}

async function handleLogout() {
  try {
    await request("/logout", { method: "POST" });
  } catch {
  }
  clearToken();
  clearStoredUser();
  currentUser = null;
  showLogin();
  showToast("已退出登录");
}

function renderSummary(summary) {
  $("#berthTotal").textContent = summary.berthTotal;
  $("#available").textContent = summary.available;
  $("#pendingReservations").textContent = summary.pendingReservations;
  $("#activeMaintenance").textContent = summary.activeMaintenance;
}

function renderBerths(items) {
  berths = items;
  $("#berthHint").textContent = `${items.length} 个泊位`;
  $("#berthGrid").innerHTML = items
    .map(
      (item) => `
        <article class="berth-card">
          <header>
            <h3>${item.name}</h3>
            ${tag(item.status)}
          </header>
          <p>${item.zone} / 限长 ${item.lengthLimit}m / 水深 ${item.depth}m</p>
          <p>岸电：${item.power}，${item.water ? "供水可用" : "无供水"}</p>
          <p>${item.remark || ""}</p>
          <div class="actions admin-only">
            <button class="small-action" data-edit-berth="${item.id}">编辑</button>
          </div>
        </article>
      `
    )
    .join("");

  const options = items
    .map((item) => `<option value="${item.id}">${item.name}（${stateLabel[item.status]}）</option>`)
    .join("");
  $$('select[name="berthId"]').forEach((select) => {
    const current = select.value;
    select.innerHTML = options;
    if (current) {
      select.value = current;
    }
  });

  applyRoleVisibility();
}

function renderReservations(items) {
  $("#reservationList").innerHTML =
    items
      .map(
        (item) => `
          <article class="record">
            <header>
              <strong>${item.vesselName} / ${item.berthName}</strong>
              ${tag(item.status)}
            </header>
            <p>${item.vesselType}，${item.ownerName} ${item.phone}</p>
            <p>${item.startDate} 至 ${item.endDate}；${item.serviceNeeds || "无额外服务需求"}</p>
            <div class="actions admin-only">
              ${item.status === "pending" ? `
                <button class="small-action" data-reservation="${item.id}" data-status="approved">通过</button>
                <button class="small-action secondary" data-reservation="${item.id}" data-status="rejected">驳回</button>
              ` : ""}
              ${item.status !== "cancelled" && item.status !== "rejected" ? `
                <button class="small-action danger" data-reservation="${item.id}" data-status="cancelled">取消</button>
              ` : ""}
            </div>
          </article>
        `
      )
      .join("") || '<p class="empty">暂无预约记录</p>';

  applyRoleVisibility();
}

function renderMaintenance(items) {
  $("#maintenanceList").innerHTML =
    items
      .map(
        (item) => `
          <article class="record">
            <header>
              <strong>${item.title} / ${item.berthName}</strong>
              ${tag(item.status)}
            </header>
            <p>${tag(item.level)} ${item.reporter} 上报，处理人：${item.handler || "未指定"}</p>
            <p>${item.description}</p>
            <div class="actions admin-only">
              ${item.status !== "processing" && item.status !== "done" ? `
                <button class="small-action" data-maintenance="${item.id}" data-status="processing">处理中</button>
              ` : ""}
              ${item.status !== "done" ? `
                <button class="small-action secondary" data-maintenance="${item.id}" data-status="done">完成</button>
              ` : ""}
            </div>
          </article>
        `
      )
      .join("") || '<p class="empty">暂无维护工单</p>';

  applyRoleVisibility();
}

async function loadData() {
  const [summary, berthItems, reservations, maintenance] = await Promise.all([
    request("/summary"),
    request("/berths"),
    request("/reservations"),
    request("/maintenance")
  ]);
  renderSummary(summary);
  renderBerths(berthItems);
  renderReservations(reservations);
  renderMaintenance(maintenance);
}

function formDataToObject(form) {
  return Object.fromEntries(new FormData(form).entries());
}

async function submitReservation(event) {
  event.preventDefault();
  const form = event.currentTarget;
  try {
    await request("/reservations", {
      method: "POST",
      body: JSON.stringify(formDataToObject(form))
    });
    form.reset();
    setDefaultDates();
    await loadData();
    showToast("预约已提交");
  } catch (error) {
    showToast(error.message);
  }
}

async function submitMaintenance(event) {
  event.preventDefault();
  if (!isAdmin()) {
    showToast("权限不足，仅管理员可创建维护工单");
    return;
  }
  const form = event.currentTarget;
  try {
    await request("/maintenance", {
      method: "POST",
      body: JSON.stringify(formDataToObject(form))
    });
    form.reset();
    await loadData();
    showToast("维护单已提交");
  } catch (error) {
    showToast(error.message);
  }
}

async function handleListAction(event) {
  const reservationId = event.target.dataset.reservation;
  const maintenanceId = event.target.dataset.maintenance;
  const editBerthId = event.target.dataset.editBerth;
  const status = event.target.dataset.status;

  if (editBerthId) {
    if (!isAdmin()) {
      showToast("权限不足，仅管理员可编辑泊位");
      return;
    }
    const berth = berths.find((b) => b.id === editBerthId);
    if (berth) {
      openEditBerthModal(berth);
    }
    return;
  }

  if (!status) {
    return;
  }

  if (!isAdmin()) {
    showToast("权限不足，仅管理员可执行此操作");
    return;
  }

  try {
    if (reservationId) {
      await request(`/reservations/${encodeURIComponent(reservationId)}`, {
        method: "PATCH",
        body: JSON.stringify({ status })
      });
      showToast("预约状态已更新");
    }
    if (maintenanceId) {
      await request(`/maintenance/${encodeURIComponent(maintenanceId)}`, {
        method: "PATCH",
        body: JSON.stringify({ status })
      });
      showToast("维护状态已更新");
    }
    await loadData();
  } catch (error) {
    showToast(error.message);
  }
}

function openEditBerthModal(berth) {
  const form = $("#editBerthForm");
  form.id.value = berth.id;
  form.name.value = berth.name;
  form.zone.value = berth.zone;
  form.lengthLimit.value = berth.lengthLimit;
  form.depth.value = berth.depth;
  form.power.value = berth.power;
  form.water.value = String(berth.water);
  form.remark.value = berth.remark || "";
  $("#editBerthModal").classList.remove("hidden");
}

function closeEditBerthModal() {
  $("#editBerthModal").classList.add("hidden");
}

async function submitEditBerth(event) {
  event.preventDefault();
  if (!isAdmin()) {
    showToast("权限不足");
    return;
  }
  const form = event.currentTarget;
  const id = form.id.value;
  const payload = {
    name: form.name.value.trim(),
    zone: form.zone.value.trim(),
    lengthLimit: Number(form.lengthLimit.value),
    depth: Number(form.depth.value),
    power: form.power.value.trim(),
    water: form.water.value === "true",
    remark: form.remark.value.trim()
  };
  try {
    await request(`/berths/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload)
    });
    closeEditBerthModal();
    await loadData();
    showToast("泊位信息已更新");
  } catch (error) {
    showToast(error.message);
  }
}

function setDefaultDates() {
  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  const format = (date) => date.toISOString().slice(0, 10);
  const startInput = document.querySelector('[name="startDate"]');
  const endInput = document.querySelector('[name="endDate"]');
  if (startInput) startInput.value = format(today);
  if (endInput) endInput.value = format(tomorrow);
}

document.addEventListener("DOMContentLoaded", async () => {
  $("#loginForm").addEventListener("submit", handleLogin);
  $("#logoutBtn").addEventListener("click", handleLogout);
  $("#reservationForm").addEventListener("submit", submitReservation);
  $("#maintenanceForm").addEventListener("submit", submitMaintenance);
  $("#reservationList").addEventListener("click", handleListAction);
  $("#maintenanceList").addEventListener("click", handleListAction);
  $("#berthGrid").addEventListener("click", handleListAction);
  $("#refreshBtn").addEventListener("click", () => loadData().then(() => showToast("数据已刷新")));
  $("#editBerthForm").addEventListener("submit", submitEditBerth);
  $$("#editBerthModal [data-close]").forEach((btn) => {
    btn.addEventListener("click", closeEditBerthModal);
  });
  $("#editBerthModal .modal-mask").addEventListener("click", closeEditBerthModal);
  setDefaultDates();

  const storedUser = getStoredUser();
  const storedToken = getToken();
  if (storedUser && storedToken) {
    try {
      const user = await request("/me");
      currentUser = user;
      setStoredUser(user);
      showApp();
      await loadData();
    } catch {
      clearToken();
      clearStoredUser();
      currentUser = null;
      showLogin();
    }
  } else {
    showLogin();
  }
});
