/**
 * Measures CloudDeploy's rollout engine against a real cluster (whatever kubeconfig points at).
 *   npm run bench            # writes bench/results.json and prints a markdown table
 * Needs images nginx:1.27-alpine, nginx:1.28-alpine, busybox:1.37 pullable by the cluster.
 */
import { writeFileSync, mkdirSync } from "fs";
import os from "os";
import { core, rollout, teardown, AppSpec } from "../src/lib/k8s";

const NS = "cd-bench";
const V1 = "nginx:1.27-alpine";
const V2 = "nginx:1.28-alpine";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const app = (name: string, image = V1): AppSpec => ({ name, namespace: NS, image, port: 80, replicas: 3 });

function pct(xs: number[], p: number) {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)];
}

/** In-cluster load generator: hammers http://<target> for `seconds`, then prints "RESULT ok fail". */
async function startLoad(target: string, seconds: number) {
  const name = `load-${Date.now()}`;
  const script =
    `ok=0; fail=0; end=$(( $(date +%s) + ${seconds} )); ` +
    `while [ $(date +%s) -lt $end ]; do ` +
    `if wget -q -T 2 -O /dev/null http://${target}/; then ok=$((ok+1)); else fail=$((fail+1)); fi; done; ` +
    `echo RESULT $ok $fail`;
  await core.createNamespacedPod({
    namespace: NS,
    body: {
      metadata: { name },
      spec: {
        restartPolicy: "Never",
        containers: [{ name: "load", image: "busybox:1.37", imagePullPolicy: "IfNotPresent", command: ["sh", "-c", script] }],
      },
    },
  });
  for (;;) { // wait until it's actually sending traffic
    const p = await core.readNamespacedPod({ name, namespace: NS });
    if (p.status?.phase === "Running") break;
    await sleep(300);
  }
  return async () => {
    for (;;) {
      const p = await core.readNamespacedPod({ name, namespace: NS });
      if (p.status?.phase === "Succeeded" || p.status?.phase === "Failed") break;
      await sleep(500);
    }
    const log = await core.readNamespacedPodLog({ name, namespace: NS });
    await core.deleteNamespacedPod({ name, namespace: NS, gracePeriodSeconds: 0 });
    const m = log.match(/RESULT (\d+) (\d+)/);
    if (!m) throw new Error(`load generator output unparseable: ${log}`);
    return { ok: +m[1], fail: +m[2] };
  };
}

async function main() {
  await core.createNamespace({ body: { metadata: { name: NS } } }).catch(() => {});
  const nodes = await core.listNode();
  const results: Record<string, unknown> = {
    measuredAt: new Date().toISOString(),
    cluster: {
      nodes: nodes.items.length,
      kubelet: nodes.items[0]?.status?.nodeInfo?.kubeletVersion,
      host: `${os.type()} ${os.arch()}, ${os.cpus().length} CPU`,
    },
  };

  // 1. Time from API call to all 3 replicas available (images already cached on the node).
  const deploys: number[] = [];
  for (let i = 0; i < 5; i++) {
    await teardown("bench-deploy", NS);
    await sleep(3000);
    const r = await rollout(app("bench-deploy"));
    if (r.status !== "succeeded") throw new Error(`deploy failed: ${r.reason}`);
    deploys.push(r.durationMs);
    console.log(`deploy #${i + 1}: ${r.durationMs}ms`);
  }
  await teardown("bench-deploy", NS);
  results.deploy = { runs: deploys, p50Ms: pct(deploys, 50), p95Ms: pct(deploys, 95) };

  // 2. Three back-to-back version upgrades under continuous traffic: plain Deployment vs CloudDeploy's.
  for (const hardened of [false, true]) {
    const name = hardened ? "bench-hardened" : "bench-plain";
    await rollout(app(name, V1), { hardened });
    const stop = await startLoad(name, 75);
    await sleep(3000);
    const times: number[] = [];
    for (const img of [V2, V1, V2]) {
      const r = await rollout(app(name, img), { hardened });
      if (r.status !== "succeeded") throw new Error(`${name} upgrade failed: ${r.reason}`);
      times.push(r.durationMs);
    }
    const load = await stop();
    await teardown(name, NS);
    results[hardened ? "upgradeHardened" : "upgradePlain"] = { ...load, rolloutsMs: times };
    console.log(`${name}: ${load.fail} failed / ${load.ok + load.fail} requests across 3 upgrades`);
  }

  // 3. Broken releases pushed into live traffic: detection + automatic rollback.
  for (const [label, bad] of [
    ["badImage", "nginx:0.0.0-does-not-exist"],
    ["crashLoop", "busybox:1.37"], // exits immediately → CrashLoopBackOff
  ] as const) {
    const name = `bench-${label.toLowerCase()}`;
    await rollout(app(name, V1));
    const stop = await startLoad(name, 60);
    await sleep(3000);
    const r = await rollout(app(name, bad), { previousImage: V1 });
    const load = await stop();
    await teardown(name, NS);
    results[label] = { ...r, ...load };
    console.log(`${label}: ${r.status}, detected in ${r.durationMs}ms, restored in ${r.rollbackMs}ms, ${load.fail} failed requests`);
  }

  mkdirSync("bench", { recursive: true });
  writeFileSync("bench/results.json", JSON.stringify(results, null, 2) + "\n");
  console.log("\nwrote bench/results.json");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
