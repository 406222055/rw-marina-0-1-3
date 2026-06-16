# rw-marina 游轮/游艇泊位预约与维护系统

这是一个最小闭环的泊位预约与维护演示系统，用于码头运营人员查看泊位状态、登记游轮或游艇靠泊预约、审批预约，并对泊位故障创建维护工单。

当前版本按“权限放开”处理：没有登录页，没有角色校验，前端入口和后端接口默认都可访问。

## 目录结构

```text
rw-marina/
  frontend/          静态前端页面
  backend/           Node.js 后端服务
    server.js        接口服务与本地 JSON 持久化
    data.json        演示数据
    schema.sql       数据库建表和初始化脚本
  README.md          项目说明
```

## 主要功能

- 泊位看板：显示泊位区域、限长、水深、岸电、供水和当前状态。
- 预约登记：填写船舶、联系人、靠泊日期和服务需求后提交预约。
- 预约审批：支持通过、驳回和取消，审批时会检查同泊位日期冲突。
- 维护报修：提交泊位故障、级别、上报人、处理人和描述。
- 维护跟进：支持把维护单改为处理中或已完成，未完成维护会占用泊位状态。
- 数据持久化：后端把业务数据保存到 `backend/data.json`。

## 启动方式

启动后端：

```bash
cd D:\project\rw-marina\backend
node server.js
```

启动前端静态服务：

```bash
cd D:\project\rw-marina\frontend
node -e "require('http').createServer((req,res)=>{const fs=require('fs');const path=require('path');const file=path.join(process.cwd(),req.url==='/'?'index.html':req.url);fs.readFile(file,(err,data)=>{if(err){res.writeHead(404);res.end('not found');return}res.end(data)})}).listen(4200)"
```

访问：

```text
http://localhost:4200
```

后端接口默认地址：

```text
http://localhost:4100/api
```

## 接口概览

- `GET /api/health`：健康检查。
- `GET /api/summary`：统计泊位、待审批预约和未完成维护。
- `GET /api/berths`：泊位列表。
- `GET /api/reservations`：预约列表。
- `POST /api/reservations`：新增预约。
- `PATCH /api/reservations/:id`：更新预约状态。
- `GET /api/maintenance`：维护单列表。
- `POST /api/maintenance`：新增维护单。
- `PATCH /api/maintenance/:id`：更新维护状态。

## 数据库脚本

`backend/schema.sql` 提供关系型数据库建表和初始化数据，包括泊位、预约、维护工单三类实体、主键、外键、状态约束和常用索引。当前演示服务直接使用 `data.json`，如果后续改成数据库存储，可以从该脚本开始迁移。

## 注意事项

- 当前版本面向本地演示，不包含生产环境鉴权、审计日志和并发锁。
- 如果要多人同时使用，建议把 JSON 持久化替换为数据库，并在预约审批和新增预约时增加事务级冲突校验。
