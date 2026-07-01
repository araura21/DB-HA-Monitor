-- Esquema complejo (RF-03) - dominio de ventas/inventario
-- Se ejecuta automáticamente al primer arranque del contenedor oracle-master
-- (gvenzl/oracle-free monta /container-entrypoint-initdb.d y corre los .sql en orden)

ALTER SESSION SET CONTAINER = FREEPDB1;

CREATE USER app_schema IDENTIFIED BY "AppSchema123"
  DEFAULT TABLESPACE users
  QUOTA UNLIMITED ON users;

GRANT CONNECT, RESOURCE TO app_schema;
GRANT CREATE VIEW TO app_schema;

ALTER SESSION SET CURRENT_SCHEMA = app_schema;

CREATE TABLE departments (
  department_id   NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name            VARCHAR2(80) NOT NULL,
  created_at      TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);

CREATE TABLE employees (
  employee_id     NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  department_id   NUMBER NOT NULL REFERENCES departments(department_id),
  full_name       VARCHAR2(120) NOT NULL,
  email           VARCHAR2(120) UNIQUE NOT NULL,
  hired_at        DATE DEFAULT SYSDATE NOT NULL
);

CREATE TABLE categories (
  category_id     NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name            VARCHAR2(80) NOT NULL UNIQUE
);

CREATE TABLE products (
  product_id      NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  category_id     NUMBER NOT NULL REFERENCES categories(category_id),
  sku             VARCHAR2(40) UNIQUE NOT NULL,
  name            VARCHAR2(150) NOT NULL,
  unit_price      NUMBER(10,2) NOT NULL CHECK (unit_price >= 0),
  created_at      TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);

CREATE TABLE warehouses (
  warehouse_id    NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name            VARCHAR2(100) NOT NULL,
  region          VARCHAR2(60) NOT NULL
);

CREATE TABLE inventory_stock (
  product_id      NUMBER NOT NULL REFERENCES products(product_id),
  warehouse_id    NUMBER NOT NULL REFERENCES warehouses(warehouse_id),
  quantity        NUMBER(10) DEFAULT 0 NOT NULL CHECK (quantity >= 0),
  updated_at      TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT pk_inventory_stock PRIMARY KEY (product_id, warehouse_id)
);

CREATE TABLE customers (
  customer_id     NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  full_name       VARCHAR2(120) NOT NULL,
  email           VARCHAR2(120) UNIQUE NOT NULL,
  country         VARCHAR2(60),
  created_at      TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);

CREATE TABLE orders (
  order_id        NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id     NUMBER NOT NULL REFERENCES customers(customer_id),
  employee_id     NUMBER NOT NULL REFERENCES employees(employee_id),
  status          VARCHAR2(20) DEFAULT 'PENDING' NOT NULL
                    CHECK (status IN ('PENDING','CONFIRMED','SHIPPED','CANCELLED')),
  order_date      TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);

CREATE TABLE order_items (
  order_item_id   NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id        NUMBER NOT NULL REFERENCES orders(order_id),
  product_id      NUMBER NOT NULL REFERENCES products(product_id),
  quantity        NUMBER(6) NOT NULL CHECK (quantity > 0),
  unit_price      NUMBER(10,2) NOT NULL
);

CREATE INDEX ix_employees_department ON employees(department_id);
CREATE INDEX ix_products_category ON products(category_id);
CREATE INDEX ix_orders_customer ON orders(customer_id);
CREATE INDEX ix_orders_employee ON orders(employee_id);
CREATE INDEX ix_order_items_order ON order_items(order_id);
CREATE INDEX ix_order_items_product ON order_items(product_id);

-- Tabla de resultados del script de tiempos de respuesta (RF-19)
CREATE TABLE response_time_results (
  result_id           NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  network_profile     VARCHAR2(60) NOT NULL,
  operation           VARCHAR2(60) NOT NULL,
  master_time_ms      NUMBER(10,2) NOT NULL,
  slave_visibility_ms NUMBER(10,2),
  recorded_at         TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);

-- Supplemental logging requerido por Oracle GoldenGate (RF-02)
ALTER TABLE departments ADD SUPPLEMENTAL LOG DATA (ALL) COLUMNS;
ALTER TABLE employees ADD SUPPLEMENTAL LOG DATA (ALL) COLUMNS;
ALTER TABLE categories ADD SUPPLEMENTAL LOG DATA (ALL) COLUMNS;
ALTER TABLE products ADD SUPPLEMENTAL LOG DATA (ALL) COLUMNS;
ALTER TABLE warehouses ADD SUPPLEMENTAL LOG DATA (ALL) COLUMNS;
ALTER TABLE inventory_stock ADD SUPPLEMENTAL LOG DATA (ALL) COLUMNS;
ALTER TABLE customers ADD SUPPLEMENTAL LOG DATA (ALL) COLUMNS;
ALTER TABLE orders ADD SUPPLEMENTAL LOG DATA (ALL) COLUMNS;
ALTER TABLE order_items ADD SUPPLEMENTAL LOG DATA (ALL) COLUMNS;

COMMIT;
