CREATE TABLE berths (
  id VARCHAR(20) PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  zone VARCHAR(80) NOT NULL,
  length_limit DECIMAL(8,2) NOT NULL,
  depth DECIMAL(8,2) NOT NULL,
  power VARCHAR(80) NOT NULL,
  water BOOLEAN NOT NULL DEFAULT TRUE,
  status VARCHAR(20) NOT NULL DEFAULT 'available',
  remark TEXT,
  CHECK (status IN ('available', 'occupied', 'maintenance'))
);

CREATE TABLE reservations (
  id VARCHAR(20) PRIMARY KEY,
  berth_id VARCHAR(20) NOT NULL,
  vessel_name VARCHAR(120) NOT NULL,
  vessel_type VARCHAR(40) NOT NULL,
  owner_name VARCHAR(80) NOT NULL,
  phone VARCHAR(30) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  service_needs TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_reservations_berth FOREIGN KEY (berth_id) REFERENCES berths(id),
  CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  CHECK (end_date >= start_date)
);

CREATE INDEX idx_reservations_berth_date ON reservations (berth_id, start_date, end_date);
CREATE INDEX idx_reservations_status ON reservations (status);

CREATE TABLE maintenance_orders (
  id VARCHAR(20) PRIMARY KEY,
  berth_id VARCHAR(20) NOT NULL,
  title VARCHAR(120) NOT NULL,
  level VARCHAR(20) NOT NULL,
  reporter VARCHAR(80) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'reported',
  description TEXT NOT NULL,
  handler VARCHAR(80),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_maintenance_berth FOREIGN KEY (berth_id) REFERENCES berths(id),
  CHECK (level IN ('normal', 'important', 'urgent')),
  CHECK (status IN ('reported', 'processing', 'done'))
);

CREATE INDEX idx_maintenance_berth_status ON maintenance_orders (berth_id, status);

INSERT INTO berths (id, name, zone, length_limit, depth, power, water, status, remark) VALUES
('B-101', '东岸 101', '东岸码头', 36, 6.5, '220V/380V', TRUE, 'available', '靠近服务大厅，适合中型游艇'),
('B-102', '东岸 102', '东岸码头', 52, 8, '380V', TRUE, 'occupied', '当前有长期停泊预约'),
('B-201', '西湾 201', '西湾游轮区', 86, 10, '380V 高负载', TRUE, 'maintenance', '岸电柜检修中'),
('B-202', '西湾 202', '西湾游轮区', 72, 9.5, '380V', TRUE, 'available', '支持夜间进港');

INSERT INTO reservations (id, berth_id, vessel_name, vessel_type, owner_name, phone, start_date, end_date, status, service_needs, created_at) VALUES
('R-1001', 'B-102', '蓝港号', '游艇', '周先生', '13800000001', '2026-06-14', '2026-06-22', 'approved', '补水、岸电、垃圾清运', '2026-06-15 09:30:00'),
('R-1002', 'B-202', '海风假日', '游轮', '林女士', '13900000002', '2026-06-20', '2026-06-21', 'pending', '需要夜间引导', '2026-06-16 02:00:00');

INSERT INTO maintenance_orders (id, berth_id, title, level, reporter, status, description, handler, created_at, updated_at) VALUES
('M-2001', 'B-201', '岸电柜跳闸', 'urgent', '码头巡检员', 'processing', 'B-201 岸电柜连续跳闸，需要电工排查。', '维修一组', '2026-06-15 14:20:00', '2026-06-16 01:10:00');
