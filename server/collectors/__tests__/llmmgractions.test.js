import test from "node:test";
import assert from "node:assert/strict";
import {
  startLlmMgrAction,
  getLlmMgrAction,
  resetLlmMgrActions,
} from "../LlmMgrActions.js";
import { LlmMgrProbe } from "../LlmMgrProbe.js";

const SPARK = {
  id: "spark2",
  isLocal: false,
  lanIp: "192.168.1.7",
  ssh: { host: "192.168.1.7", user: "rmunn", auth: "key" },
};

/** Stub the probe's transport for every LlmMgrProbe this test creates. */
function stubRun(handler) {
  const orig = LlmMgrProbe.prototype._run;
  LlmMgrProbe.prototype._run = handler;
  return () => {
    LlmMgrProbe.prototype._run = orig;
  };
}

test("a switch runs to done and the job is pollable", async () => {
  resetLlmMgrActions();
  const restore = stubRun(async (argv) => {
    assert.deepEqual(argv, ["switch", "qwen38-flash-next-tp1-262k"]);
    return "stopping… waiting for memory… ready";
  });
  try {
    const { job } = startLlmMgrAction(SPARK, {
      action: "switch",
      profile: "qwen38-flash-next-tp1-262k",
    });
    assert.equal(job.state, "running");
    // let the runner settle
    await new Promise((r) => setTimeout(r, 20));
    const now = getLlmMgrAction("spark2");
    assert.equal(now.state, "done");
    assert.match(now.output.join("\n"), /ready/);
  } finally {
    restore();
  }
});

test("a second action while one runs is rejected", async () => {
  resetLlmMgrActions();
  const restore = stubRun(async () => {
    await new Promise((r) => setTimeout(r, 500));
    return "ok";
  });
  try {
    startLlmMgrAction(SPARK, { action: "stop" });
    assert.throws(
      () => startLlmMgrAction(SPARK, { action: "switch", profile: "p" }),
      /already running/
    );
  } finally {
    restore();
    resetLlmMgrActions();
  }
});

test("unknown action and bad profile tokens are refused before any exec", () => {
  resetLlmMgrActions();
  assert.throws(
    () => startLlmMgrAction(SPARK, { action: "reboot" }),
    /Unknown action/
  );
  assert.throws(
    () => startLlmMgrAction(SPARK, { action: "switch", profile: "p; rm -rf /" }),
    /Invalid llm-mgr profile/
  );
  assert.equal(getLlmMgrAction("spark2"), null);
});

test("a missing llm-mgr install is a clean failure, not a crash", async () => {
  resetLlmMgrActions();
  const restore = stubRun(async () => "__LLMMGR_MISSING__");
  try {
    startLlmMgrAction(SPARK, { action: "stop" });
    await new Promise((r) => setTimeout(r, 20));
    const now = getLlmMgrAction("spark2");
    assert.equal(now.state, "failed");
    assert.match(now.error, /not installed/);
  } finally {
    restore();
    resetLlmMgrActions();
  }
});

test("an ssh failure marks the job failed with the reason", async () => {
  resetLlmMgrActions();
  const restore = stubRun(async () => {
    throw new Error("SSH to 192.168.1.7 failed: connection refused");
  });
  try {
    startLlmMgrAction(SPARK, { action: "switch", profile: "p" });
    await new Promise((r) => setTimeout(r, 20));
    const now = getLlmMgrAction("spark2");
    assert.equal(now.state, "failed");
    assert.match(now.error, /connection refused/);
  } finally {
    restore();
    resetLlmMgrActions();
  }
});
