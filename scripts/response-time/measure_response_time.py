#!/usr/bin/env python3
"""
Mide tiempos de respuesta (RF-18, RF-19) sobre el esquema complejo replicado
por GoldenGate, para un perfil de red dado (aplicado previamente con
scripts/network-sim/apply_profile.sh).

Para cada iteración:
  1. Inserta un pedido (orders + order_items) en el Master y mide cuánto tarda el commit.
  2. Hace polling sobre el Slave hasta que el pedido es visible (o hasta un timeout),
     midiendo el tiempo de propagación de GoldenGate.
  3. Guarda cada medición en results/<perfil>.csv y en la tabla response_time_results del Master.

Uso:
  python measure_response_time.py --profile wan-high-latency --iterations 20
"""

import argparse
import csv
import os
import time
from datetime import datetime

import oracledb

DEFAULT_MASTER_DSN = os.environ.get("ORACLE_MASTER_CONNECT", "localhost:1521/FREEPDB1")
DEFAULT_SLAVE_DSN = os.environ.get("ORACLE_SLAVE_CONNECT", "localhost:1522/FREEPDB1")
APP_USER = os.environ.get("APP_USER", "app_schema")
APP_PASSWORD = os.environ.get("APP_USER_PASSWORD", "AppSchema123")
POLL_INTERVAL_S = 0.05
POLL_TIMEOUT_S = 15

RESULTS_DIR = os.path.join(os.path.dirname(__file__), "results")


def insert_order(master_conn) -> tuple[int, float]:
    cursor = master_conn.cursor()
    start = time.perf_counter()
    order_id_var = cursor.var(int)
    cursor.execute(
        """
        INSERT INTO orders (customer_id, employee_id, status)
        VALUES (1, 1, 'CONFIRMED')
        RETURNING order_id INTO :order_id
        """,
        order_id=order_id_var,
    )
    order_id = order_id_var.getvalue()[0]
    cursor.execute(
        """
        INSERT INTO order_items (order_id, product_id, quantity, unit_price)
        VALUES (:order_id, 1, 1, 89.90)
        """,
        order_id=order_id,
    )
    master_conn.commit()
    elapsed_ms = (time.perf_counter() - start) * 1000
    cursor.close()
    return order_id, elapsed_ms


def wait_for_visibility(slave_conn, order_id: int) -> float:
    cursor = slave_conn.cursor()
    start = time.perf_counter()
    deadline = start + POLL_TIMEOUT_S
    while time.perf_counter() < deadline:
        cursor.execute("SELECT COUNT(*) FROM orders WHERE order_id = :order_id", order_id=order_id)
        (count,) = cursor.fetchone()
        if count > 0:
            cursor.close()
            return (time.perf_counter() - start) * 1000
        time.sleep(POLL_INTERVAL_S)
    cursor.close()
    return -1.0  # no llegó dentro del timeout: se registra como -1 para análisis posterior


def store_result(master_conn, profile: str, operation: str, master_ms: float, slave_ms: float):
    cursor = master_conn.cursor()
    cursor.execute(
        """
        INSERT INTO response_time_results
            (network_profile, operation, master_time_ms, slave_visibility_ms)
        VALUES (:profile, :operation, :master_ms, :slave_ms)
        """,
        profile=profile,
        operation=operation,
        master_ms=master_ms,
        slave_ms=None if slave_ms < 0 else slave_ms,
    )
    master_conn.commit()
    cursor.close()


def append_csv(profile: str, rows: list[dict]):
    os.makedirs(RESULTS_DIR, exist_ok=True)
    path = os.path.join(RESULTS_DIR, f"{profile}.csv")
    file_exists = os.path.isfile(path)
    with open(path, "a", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=["timestamp", "profile", "iteration", "master_ms", "slave_visibility_ms"])
        if not file_exists:
            writer.writeheader()
        writer.writerows(rows)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--profile", required=True, help="Nombre del perfil de red aplicado (ej. wan-high-latency)")
    parser.add_argument("--iterations", type=int, default=20, help="Número de operaciones a medir")
    parser.add_argument("--master-dsn", default=DEFAULT_MASTER_DSN)
    parser.add_argument("--slave-dsn", default=DEFAULT_SLAVE_DSN)
    args = parser.parse_args()

    master_conn = oracledb.connect(user=APP_USER, password=APP_PASSWORD, dsn=args.master_dsn)
    slave_conn = oracledb.connect(user=APP_USER, password=APP_PASSWORD, dsn=args.slave_dsn)

    rows = []
    for i in range(1, args.iterations + 1):
        order_id, master_ms = insert_order(master_conn)
        slave_ms = wait_for_visibility(slave_conn, order_id)
        store_result(master_conn, args.profile, "insert_order", master_ms, slave_ms)
        rows.append(
            {
                "timestamp": datetime.utcnow().isoformat(),
                "profile": args.profile,
                "iteration": i,
                "master_ms": round(master_ms, 2),
                "slave_visibility_ms": round(slave_ms, 2) if slave_ms >= 0 else "timeout",
            }
        )
        print(f"[{i}/{args.iterations}] master={master_ms:.2f}ms slave_visibility={slave_ms:.2f}ms")

    append_csv(args.profile, rows)
    master_conn.close()
    slave_conn.close()
    print(f"Resultados guardados en results/{args.profile}.csv y en response_time_results (Master)")


if __name__ == "__main__":
    main()
