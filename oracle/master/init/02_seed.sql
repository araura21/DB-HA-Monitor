-- Datos de ejemplo para validar la replicación GoldenGate sobre el esquema complejo.
-- Solo se carga en el Master; GoldenGate debe propagar estos registros al Slave.

ALTER SESSION SET CONTAINER = FREEPDB1;
ALTER SESSION SET CURRENT_SCHEMA = app_schema;

INSERT INTO departments (name) VALUES ('Ventas');
INSERT INTO departments (name) VALUES ('Logística');
INSERT INTO departments (name) VALUES ('Soporte');

INSERT INTO employees (department_id, full_name, email) VALUES (1, 'Andrea Raura', 'araura@example.com');
INSERT INTO employees (department_id, full_name, email) VALUES (1, 'David Pilaguano', 'dpilaguano@example.com');
INSERT INTO employees (department_id, full_name, email) VALUES (2, 'Erick Tufiño', 'etufino@example.com');

INSERT INTO categories (name) VALUES ('Electrónica');
INSERT INTO categories (name) VALUES ('Hogar');
INSERT INTO categories (name) VALUES ('Oficina');

INSERT INTO products (category_id, sku, name, unit_price) VALUES (1, 'ELEC-001', 'Router Wi-Fi 6', 89.90);
INSERT INTO products (category_id, sku, name, unit_price) VALUES (1, 'ELEC-002', 'Switch 8 puertos', 45.50);
INSERT INTO products (category_id, sku, name, unit_price) VALUES (2, 'HOG-001', 'Silla ergonómica', 120.00);
INSERT INTO products (category_id, sku, name, unit_price) VALUES (3, 'OFI-001', 'Monitor 24"', 150.00);

INSERT INTO warehouses (name, region) VALUES ('Bodega Central', 'Quito');
INSERT INTO warehouses (name, region) VALUES ('Bodega Norte', 'Ibarra');

INSERT INTO inventory_stock (product_id, warehouse_id, quantity) VALUES (1, 1, 50);
INSERT INTO inventory_stock (product_id, warehouse_id, quantity) VALUES (2, 1, 30);
INSERT INTO inventory_stock (product_id, warehouse_id, quantity) VALUES (3, 2, 15);
INSERT INTO inventory_stock (product_id, warehouse_id, quantity) VALUES (4, 2, 20);

INSERT INTO customers (full_name, email, country) VALUES ('Juan Pérez', 'jperez@example.com', 'Ecuador');
INSERT INTO customers (full_name, email, country) VALUES ('María Gómez', 'mgomez@example.com', 'Ecuador');

INSERT INTO orders (customer_id, employee_id, status) VALUES (1, 1, 'CONFIRMED');
INSERT INTO orders (customer_id, employee_id, status) VALUES (2, 2, 'PENDING');

INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES (1, 1, 2, 89.90);
INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES (1, 3, 1, 120.00);
INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES (2, 4, 3, 150.00);

COMMIT;
