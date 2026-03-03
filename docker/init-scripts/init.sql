-- Users
CREATE USER IF NOT EXISTS 'repl_user'@'%' IDENTIFIED BY 'repl_pass_789';
GRANT REPLICATION SLAVE ON *.* TO 'repl_user'@'%';

CREATE USER IF NOT EXISTS 'app_user'@'%' IDENTIFIED BY 'app_pass_456';
GRANT ALL PRIVILEGES ON *.* TO 'app_user'@'%';

CREATE USER IF NOT EXISTS 'monitor_user'@'%' IDENTIFIED BY 'monitor_pass_123';
GRANT SELECT ON *.* TO 'monitor_user'@'%';

FLUSH PRIVILEGES;

CREATE DATABASE IF NOT EXISTS test_cluster;
CREATE DATABASE IF NOT EXISTS legacy_data;

USE test_cluster;
-- Tables for Phase 3 and 5
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(100) UNIQUE NOT NULL,
  age INT,
  city VARCHAR(100),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  node_created VARCHAR(50)
);

USE legacy_data;
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(100) UNIQUE NOT NULL,
  age INT,
  city VARCHAR(100),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  node_created VARCHAR(50)
);

USE test_cluster;
CREATE TABLE IF NOT EXISTS audit_events (
  id INT AUTO_INCREMENT PRIMARY KEY,
  timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  event_type VARCHAR(50),
  table_name VARCHAR(100),
  record_id INT,
  user VARCHAR(100),
  origin_node VARCHAR(50),
  new_data JSON,
  status VARCHAR(50)
);

CREATE TABLE IF NOT EXISTS audit_galera_status (
  id INT AUTO_INCREMENT PRIMARY KEY,
  timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  wsrep_cluster_size INT,
  wsrep_local_state_comment VARCHAR(100),
  wsrep_repl_keys_total BIGINT,
  wsrep_repl_keys_bytes BIGINT,
  wsrep_flow_control_paused_ns BIGINT
);

CREATE TABLE IF NOT EXISTS audit_replication (
  id INT AUTO_INCREMENT PRIMARY KEY,
  timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  node_name VARCHAR(50),
  seconds_behind_master INT,
  slave_io_running VARCHAR(10),
  slave_sql_running VARCHAR(10)
);

-- Audit Triggers
DELIMITER $$
CREATE TRIGGER IF NOT EXISTS tr_users_after_insert
AFTER INSERT ON users
FOR EACH ROW
BEGIN
  INSERT INTO audit_events 
  (event_type, table_name, record_id, user, origin_node, new_data, status)
  VALUES 
  ('INSERT', 'users', NEW.id, USER(), @@hostname, 
   JSON_OBJECT('name', NEW.name, 'email', NEW.email), 'success');
END$$

CREATE TRIGGER IF NOT EXISTS tr_users_after_update
AFTER UPDATE ON users
FOR EACH ROW
BEGIN
  INSERT INTO audit_events 
  (event_type, table_name, record_id, user, origin_node, new_data, status)
  VALUES 
  ('UPDATE', 'users', NEW.id, USER(), @@hostname, 
   JSON_OBJECT('name', NEW.name, 'email', NEW.email), 'success');
END$$

CREATE TRIGGER IF NOT EXISTS tr_users_after_delete
AFTER DELETE ON users
FOR EACH ROW
BEGIN
  INSERT INTO audit_events 
  (event_type, table_name, record_id, user, origin_node, new_data, status)
  VALUES 
  ('DELETE', 'users', OLD.id, USER(), @@hostname, 
   JSON_OBJECT('id', OLD.id), 'success');
END$$
DELIMITER ;
