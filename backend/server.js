const http = require("http");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");

const PORT = Number(process.env.PORT || 4100);
const DATA_FILE = path.join(__dirname, "data.json");

const defaultData = {
  berths: [
    {
      id: "B-101",
      name: "东岸 101",
      zone: "东岸码头",
      lengthLimit: 36,
      depth: 6.5,
      power: "220V/380V",
      water: true,
      status: "available",
      remark: "靠近服务大厅，适合中型游艇"
    },
    {
      id: "B-102",
      name: "东岸 102",
      zone: "东岸码头",
      lengthLimit: 52,
      depth: 8,
      power: "380V",
      water: true,
      status: "occupied",
      remark: "当前有长期停泊预约"
    },
    {
      id: "B-201",
      name: "西湾 201",
      zone: "西湾游轮区",
      lengthLimit: 86,
      depth: 10,
      power: "380V 高负载",
      water: true,
      status: "maintenance",
      remark: "岸电柜检修中"
    },
    {
      id: "B-202",
      name: "西湾 202",
      zone: "西湾游轮区",
      lengthLimit: 72,
      depth: 9.5,
      power: "380V",
      water: true,
      status: "available",
      remark: "支持夜间进港"
    }
  ],
  reservations: [
    {
      id: "R-1001",
      berthId: "B-102",
      vesselName: "蓝港号",
      vesselType: "游艇",
      ownerName: "周先生",
      phone: "13800000001",
      startDate: "2026-06-14",
      endDate: "2026-06-22",
      status: "approved",
      serviceNeeds: "补水、岸电、垃圾清运",
      createdAt: "2026-06-15T09:30:00.000Z"
    },
    {
      id: "R-1002",
      berthId: "B-202",
      vesselName: "海风假日",
      vesselType: "游轮",
      ownerName: "林女士",
      phone: "13900000002",
      startDate: "2026-06-20",
      endDate: "2026-06-21",
      status: "pending",
      serviceNeeds: "需要夜间引导",
      createdAt: "2026-06-16T02:00:00.000Z"
    }
  ],
  maintenanceOrders: [
    {
      id: "M-2001",
      berthId: "B-201",
      title: "岸电柜跳闸",
      level: "urgent",
      reporter: "码头巡检员",
      status: "processing",
      description: "B-201 岸电柜连续跳闸，需要电工排查。",
      handler: "维修一组",
      createdAt: "2026-06-15T14:20:00.000Z",
      updatedAt: "2026-06-16T01:10:00.000Z"
    }
  ]
};

function readData() {
  if (!fs.existsSync(DATA_FILE)) {
    writeData(defaultData);
    return structuredClone(defaultData);
  }

  const raw = fs.readFileSync(DATA_FILE, "utf8");
  return JSON.parse(raw);
}

function writeData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

function sendJson(res, statusCode, body) {
  const payload = JSON.stringify(body);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  });
  res.end(payload);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) {
        req.destroy();
        reject(new Error("请求体过大"));
      }
    });
    req.on("end", () => {
      if (!body) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error("JSON 格式错误"));
      }
    });
  });
}

function nextId(prefix, items) {
  const max = items.reduce((current, item) => {
    const number = Number(String(item.id).replace(`${prefix}-`, ""));
    return Number.isFinite(number) ? Math.max(current, number) : current;
  }, 0);
  return `${prefix}-${max + 1}`;
}

function requireFields(payload, fields) {
  const missing = fields.filter((field) => !String(payload[field] || "").trim());
  if (missing.length > 0) {
    return `缺少必填字段：${missing.join("、")}`;
  }
  return "";
}

function hasDateConflict(existing, incoming) {
  if (existing.berthId !== incoming.berthId) {
    return false;
  }
  if (!["pending", "approved"].includes(existing.status)) {
    return false;
  }
  const oldStart = new Date(existing.startDate).getTime();
  const oldEnd = new Date(existing.endDate).getTime();
  const newStart = new Date(incoming.startDate).getTime();
  const newEnd = new Date(incoming.endDate).getTime();
  return newStart <= oldEnd && newEnd >= oldStart;
}

function buildSummary(data) {
  return {
    berthTotal: data.berths.length,
    available: data.berths.filter((item) => item.status === "available").length,
    pendingReservations: data.reservations.filter((item) => item.status === "pending").length,
    activeMaintenance: data.maintenanceOrders.filter((item) => item.status !== "done").length
  };
}

function updateBerthStatus(data) {
  const today = new Date().toISOString().slice(0, 10);
  const activeReservationBerths = new Set(
    data.reservations
      .filter((item) => item.status === "approved" && item.startDate <= today && item.endDate >= today)
      .map((item) => item.berthId)
  );
  const activeMaintenanceBerths = new Set(
    data.maintenanceOrders.filter((item) => item.status !== "done").map((item) => item.berthId)
  );

  data.berths = data.berths.map((berth) => {
    let status = "available";
    if (activeMaintenanceBerths.has(berth.id)) {
      status = "maintenance";
    } else if (activeReservationBerths.has(berth.id)) {
      status = "occupied";
    }
    return { ...berth, status };
  });
}

function getRoutes(req, res, pathname) {
  const data = readData();
  updateBerthStatus(data);
  writeData(data);

  if (pathname === "/api/health") {
    sendJson(res, 200, { ok: true, service: "rw-marina-backend" });
    return true;
  }

  if (pathname === "/api/summary") {
    sendJson(res, 200, buildSummary(data));
    return true;
  }

  if (pathname === "/api/berths") {
    sendJson(res, 200, data.berths);
    return true;
  }

  if (pathname === "/api/reservations") {
    const reservations = data.reservations
      .map((item) => ({
        ...item,
        berthName: data.berths.find((berth) => berth.id === item.berthId)?.name || item.berthId
      }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    sendJson(res, 200, reservations);
    return true;
  }

  if (pathname === "/api/maintenance") {
    const orders = data.maintenanceOrders
      .map((item) => ({
        ...item,
        berthName: data.berths.find((berth) => berth.id === item.berthId)?.name || item.berthId
      }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    sendJson(res, 200, orders);
    return true;
  }

  return false;
}

async function postRoutes(req, res, pathname) {
  const data = readData();
  const payload = await readBody(req);

  if (pathname === "/api/reservations") {
    const error = requireFields(payload, [
      "berthId",
      "vesselName",
      "vesselType",
      "ownerName",
      "phone",
      "startDate",
      "endDate"
    ]);
    if (error) {
      sendJson(res, 400, { message: error });
      return true;
    }

    const berth = data.berths.find((item) => item.id === payload.berthId);
    if (!berth) {
      sendJson(res, 404, { message: "泊位不存在" });
      return true;
    }
    if (berth.status === "maintenance") {
      sendJson(res, 409, { message: "该泊位正在维护，暂不能预约" });
      return true;
    }
    if (new Date(payload.startDate) > new Date(payload.endDate)) {
      sendJson(res, 400, { message: "离港日期不能早于到港日期" });
      return true;
    }

    const reservation = {
      id: nextId("R", data.reservations),
      berthId: payload.berthId,
      vesselName: payload.vesselName.trim(),
      vesselType: payload.vesselType.trim(),
      ownerName: payload.ownerName.trim(),
      phone: payload.phone.trim(),
      startDate: payload.startDate,
      endDate: payload.endDate,
      status: "pending",
      serviceNeeds: String(payload.serviceNeeds || "").trim(),
      createdAt: new Date().toISOString()
    };

    if (data.reservations.some((item) => hasDateConflict(item, reservation))) {
      sendJson(res, 409, { message: "所选泊位在该时间段已有预约" });
      return true;
    }

    data.reservations.push(reservation);
    writeData(data);
    sendJson(res, 201, reservation);
    return true;
  }

  if (pathname === "/api/maintenance") {
    const error = requireFields(payload, ["berthId", "title", "level", "reporter", "description"]);
    if (error) {
      sendJson(res, 400, { message: error });
      return true;
    }

    const berth = data.berths.find((item) => item.id === payload.berthId);
    if (!berth) {
      sendJson(res, 404, { message: "泊位不存在" });
      return true;
    }

    const now = new Date().toISOString();
    const order = {
      id: nextId("M", data.maintenanceOrders),
      berthId: payload.berthId,
      title: payload.title.trim(),
      level: payload.level,
      reporter: payload.reporter.trim(),
      status: "reported",
      description: payload.description.trim(),
      handler: String(payload.handler || "").trim(),
      createdAt: now,
      updatedAt: now
    };

    data.maintenanceOrders.push(order);
    updateBerthStatus(data);
    writeData(data);
    sendJson(res, 201, order);
    return true;
  }

  return false;
}

async function patchRoutes(req, res, pathname) {
  const data = readData();
  const payload = await readBody(req);

  const reservationMatch = pathname.match(/^\/api\/reservations\/([^/]+)$/);
  if (reservationMatch) {
    const reservation = data.reservations.find((item) => item.id === decodeURIComponent(reservationMatch[1]));
    if (!reservation) {
      sendJson(res, 404, { message: "预约不存在" });
      return true;
    }

    if (!["pending", "approved", "rejected", "cancelled"].includes(payload.status)) {
      sendJson(res, 400, { message: "预约状态无效" });
      return true;
    }

    if (payload.status === "approved") {
      const conflict = data.reservations.some(
        (item) => item.id !== reservation.id && hasDateConflict(item, reservation)
      );
      if (conflict) {
        sendJson(res, 409, { message: "该预约与已有预约冲突，不能审批通过" });
        return true;
      }
    }

    reservation.status = payload.status;
    writeData(data);
    sendJson(res, 200, reservation);
    return true;
  }

  const maintenanceMatch = pathname.match(/^\/api\/maintenance\/([^/]+)$/);
  if (maintenanceMatch) {
    const order = data.maintenanceOrders.find((item) => item.id === decodeURIComponent(maintenanceMatch[1]));
    if (!order) {
      sendJson(res, 404, { message: "维护单不存在" });
      return true;
    }

    if (!["reported", "processing", "done"].includes(payload.status)) {
      sendJson(res, 400, { message: "维护状态无效" });
      return true;
    }

    order.status = payload.status;
    order.handler = String(payload.handler || order.handler || "").trim();
    order.updatedAt = new Date().toISOString();
    updateBerthStatus(data);
    writeData(data);
    sendJson(res, 200, order);
    return true;
  }

  return false;
}

const server = http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, `http://${req.headers.host}`);

  if (req.method === "OPTIONS") {
    sendJson(res, 204, {});
    return;
  }

  try {
    if (req.method === "GET" && getRoutes(req, res, pathname)) {
      return;
    }
    if (req.method === "POST" && (await postRoutes(req, res, pathname))) {
      return;
    }
    if (req.method === "PATCH" && (await patchRoutes(req, res, pathname))) {
      return;
    }
    sendJson(res, 404, { message: "接口不存在" });
  } catch (error) {
    sendJson(res, 500, { message: error.message || "服务异常" });
  }
});

server.listen(PORT, () => {
  console.log(`rw-marina backend listening on http://localhost:${PORT}`);
});
