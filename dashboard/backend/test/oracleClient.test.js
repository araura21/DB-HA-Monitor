import test from "node:test";
import assert from "node:assert/strict";
import oracledb from "oracledb";
import { getInstancesFromDb, getResponseTimeSeriesFromDb as series } from "../src/services/oracleClient.js";

test("20 paneles simultáneos comparten las tres consultas y renuevan al terminar", async (t) => {
  const execute = t.mock.fn(async () => ({ rows: [] }));
  const close = t.mock.fn(async () => {});
  const connect = t.mock.method(oracledb, "getConnection", async () => ({ execute, close }));
  const panel = () => Promise.all([getInstancesFromDb(), series("lan")]);
  const panels = await Promise.all(Array.from({ length: 20 }, panel));
  for (const [nodes, points] of panels) {
    assert.deepEqual(nodes.map(node => node.status), ["ACTIVE", "SYNCED"]);
    assert.deepEqual(points, []);
  }
  assert.equal(connect.mock.callCount(), 3);
  assert.equal(execute.mock.callCount(), 3);
  assert.equal(close.mock.callCount(), 3);
  await panel();
  assert.equal(connect.mock.callCount(), 6);
});

test("perfiles y límites distintos mantienen lecturas independientes", async (t) => {
  const connect = t.mock.method(oracledb, "getConnection", async () => ({
    execute: async (_, { profile, limit }) => ({ rows: [{ RECORDED_AT: profile, MASTER_TIME_MS: limit }] }),
    close: async () => {},
  }));
  const results = await Promise.all([series("lan"), series("wan"), series("wan", 5)]);
  assert.equal(connect.mock.callCount(), 3);
  assert.deepEqual(results.map(([p]) => [p.timestamp, p.masterMs]), [["lan", 30], ["wan", 30], ["wan", 5]]);
});

test("un fallo compartido permite reintentar", async (t) => {
  const connect = t.mock.method(oracledb, "getConnection", async () => { throw new Error("offline"); });
  await Promise.all([assert.rejects(series("lan"), /offline/), assert.rejects(series("lan"), /offline/)]);
  assert.equal(connect.mock.callCount(), 1);
  await assert.rejects(series("lan"), /offline/);
  assert.equal(connect.mock.callCount(), 2);
});

test("una lectura lenta no sustituye ni borra la siguiente", async (t) => {
  let now = 0;
  t.mock.method(performance, "now", () => now);
  const releases = [];
  const connect = t.mock.method(oracledb, "getConnection", () => new Promise(resolve => {
    releases.push(() => resolve({ execute: async () => ({ rows: [] }), close: async () => {} }));
  }));
  const first = series("lan");
  now = 3000;
  const second = series("lan");
  assert.equal(connect.mock.callCount(), 2);
  releases[0]();
  await first;
  const third = series("lan");
  assert.equal(connect.mock.callCount(), 2);
  releases[1]();
  await Promise.all([second, third]);
});
