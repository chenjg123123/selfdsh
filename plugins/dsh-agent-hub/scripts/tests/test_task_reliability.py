"""Many tasks at once: nothing may get lost between the hub, agent_client.py and the executor.

SimHub below follows the hub's own rules (services/dsh-hub/lib/hub.js) for what matters here:
leases that run out and are requeued, a requeued task given back to the worker that still holds
it (reclaim), a heartbeat's `running` list that requeues what it leaves out (worker-lost) and
refuses more than 64 ids, a result from an earlier attempt refused (409 stale-attempt), a task
dead once its retries are used up, and `release` that gives a task to someone else for good.

The worker side is the real Bridge; the executor is a stand-in that works one task at a time,
the way worker_executor.py does. Time is simulated, so an hour of queueing runs in a second.
"""
import json
import os
import shutil
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import agent_client as ac  # noqa: E402


class SimHub:
    MAX_RUNNING = 64
    GRACE = 30
    MAX_RETRIES = 2

    def __init__(self, clock, lease=60, agent_id="w1"):
        self.clock, self.lease, self.agent_id = clock, lease, agent_id
        self.tasks = {}
        self.order = []
        self.events = []
        self.fail_artifact = set()
        self.runtime = None

    # --- publisher side --------------------------------------------------------
    def dispatch(self, tid, inputs=()):
        self.tasks[tid] = {"task_id": tid, "status": "pending", "attempts": 0, "assigned": None, "lease_until": None,
                           "leased_at": None, "last_holder": None, "declined": set(), "inputs": list(inputs),
                           "result": None}
        self.order.append(tid)

    # --- hub rules ---------------------------------------------------------------
    def _event(self, tid, kind, why=""):
        self.events.append((self.clock(), tid, kind, why))

    def _requeue(self, t, why):
        if t["attempts"] > self.MAX_RETRIES:
            t["status"] = "dead"
            self._event(t["task_id"], "dead", why)
        else:
            t["status"] = "pending"
            self._event(t["task_id"], "requeued", why)
        t["last_holder"] = t["assigned"]
        t["assigned"] = t["lease_until"] = t["leased_at"] = None

    def _reclaimable(self, t, agent):
        return t is not None and t["status"] == "pending" and t["assigned"] is None and t["last_holder"] == agent

    def _reclaim(self, t, agent):
        t["status"], t["assigned"] = "running", agent
        t["lease_until"], t["leased_at"], t["last_holder"] = self.clock() + self.lease, self.clock(), None
        self._event(t["task_id"], "reclaimed")

    def sweep(self):
        for t in self.tasks.values():
            if t["status"] == "running" and t["lease_until"] is not None and t["lease_until"] < self.clock():
                self._requeue(t, f"lease expired ({t['assigned']})")

    def _owned(self, agent, tid, attempt=None):
        t = self.tasks.get(tid)
        if self._reclaimable(t, agent):
            self._reclaim(t, agent)
        if t is None or t["assigned"] != agent:
            raise ac.HubError(404, "task-not-found", "no such task leased by this agent")
        if t["status"] != "running":
            raise ac.HubError(409, "task-not-active", f"task is {t['status']}")
        if attempt is not None and attempt != t["attempts"]:
            raise ac.HubError(409, "stale-attempt", f"attempt {attempt} is over (now {t['attempts']})")
        return t

    # --- the worker's client API (what agent_client.HubClient offers) -------------
    def heartbeat(self, status="idle", workspaces=None, running=None):
        agent = self.agent_id
        if running is not None and len(running) > self.MAX_RUNNING:
            raise ac.HubError(400, "bad-running", f"running must be a list of at most {self.MAX_RUNNING} task ids")
        abort = []
        if running is not None:
            for tid in running:
                t = self.tasks.get(tid)
                if self._reclaimable(t, agent):
                    self._reclaim(t, agent)
                    continue
                if t is None or t["assigned"] != agent or t["status"] != "running":
                    abort.append(tid)
            for t in self.tasks.values():
                if t["assigned"] != agent or t["status"] != "running" or t["task_id"] in running:
                    continue
                if self.clock() - t["leased_at"] < self.GRACE:
                    continue
                self._requeue(t, f"worker-lost: {agent} no longer reports it")
        return {"ok": True, "abort": abort}

    def poll(self, max_tasks=1, wait=0):
        out = []
        for tid in self.order:
            t = self.tasks[tid]
            if len(out) >= max_tasks:
                break
            if t["status"] != "pending" or self.agent_id in t["declined"]:
                continue
            t["attempts"] += 1
            t["status"], t["assigned"] = "running", self.agent_id
            t["lease_until"], t["leased_at"], t["last_holder"] = self.clock() + self.lease, self.clock(), None
            self._event(tid, "leased", str(t["attempts"]))
            out.append({"protocol": "dsh-agent/2.0", "task_id": tid, "type": "code", "title": f"T {tid}",
                        "instruction": "do", "attempt": t["attempts"],
                        "inputs": [{"name": n} for n in t["inputs"]]})
        return out

    def artifact(self, tid, name, from_task=None):
        if (tid, name) in self.fail_artifact:
            self.fail_artifact.discard((tid, name))
            raise OSError("connection reset while downloading")
        return b"input"

    def progress(self, tid, progress=None, message=None, stage=None, renew=False, attempt=None):
        t = self._owned(self.agent_id, tid, attempt)
        t["lease_until"] = self.clock() + self.lease
        return {"ok": True}

    def session(self, tid, entries):
        self._owned(self.agent_id, tid)
        return {"ok": True}

    def result(self, tid, status, summary="", files=(), error=None, needs_input=None, attempt=None):
        t = self._owned(self.agent_id, tid, attempt)
        t["status"] = status
        t["assigned"] = t["lease_until"] = None
        t["result"] = summary
        self._event(tid, status)
        return {"ok": True}

    def release(self, tid, reason=None):
        t = self._owned(self.agent_id, tid)
        t["status"], t["assigned"], t["lease_until"] = "pending", None, None
        t["attempts"] = max(0, t["attempts"] - 1)
        t["declined"].add(self.agent_id)
        self._event(tid, "released", reason or "")
        return {"ok": True}


class SimExecutor:
    """One task at a time, like worker_executor.py: claim inbox -> working, work, write outbox."""

    def __init__(self, root, clock, seconds_per_task):
        self.root, self.clock, self.per = root, clock, seconds_per_task
        self.current = None
        self.runs = {}
        self.up = True

    def step(self):
        if not self.up:
            return
        if self.current is not None:
            tid, done_at = self.current
            if self.clock() < done_at:
                return
            work = os.path.join(self.root, "working", tid)
            out = os.path.join(self.root, "outbox", tid)
            if os.path.isdir(work):
                shutil.move(work, out)
                with open(os.path.join(out, "result.json"), "w", encoding="utf-8") as f:
                    json.dump({"status": "completed", "summary": f"did {tid}"}, f)
            self.current = None
        inbox = os.path.join(self.root, "inbox")
        for tid in sorted(os.listdir(inbox)):
            d = os.path.join(inbox, tid)
            if tid.startswith(".") or not os.path.isfile(os.path.join(d, "task.json")):
                continue
            if os.path.exists(os.path.join(d, ac.ABORT_MARK)):
                continue
            os.replace(d, os.path.join(self.root, "working", tid))
            self.runs[tid] = self.runs.get(tid, 0) + 1
            self.current = (tid, self.clock() + self.per)
            return


class Sim:
    STEP = 5

    def __init__(self, tasks, max_tasks, per_task, lease=60, heartbeat_every=30, inputs=False):
        self.now = 1_000_000.0
        self.dir = tempfile.mkdtemp(prefix="dsh-rel-")
        self.root = os.path.join(self.dir, "exchange")
        clock = lambda: self.now  # noqa: E731
        self.hub = SimHub(clock, lease=lease)
        self.logs = []
        self.bridge = ac.Bridge(self.hub, self.root, max_tasks, log=self.logs.append, node="n1", wait=0,
                                wall_clock=clock, executor_alive=lambda: self.ex.up)
        self.ex = SimExecutor(self.root, clock, per_task)
        self.every = heartbeat_every
        self.next_hb = self.now
        for i in range(tasks):
            self.hub.dispatch(f"t{i:04d}", inputs=["in.txt"] if inputs else ())

    def cycle(self):
        self.hub.sweep()
        try:
            if self.now >= self.next_hb:
                self.bridge.heartbeat("busy" if self.bridge.full else "idle")
                self.next_hb = self.now + self.every
            self.bridge.push()
            self.bridge.renew()
            self.bridge.pull()
        except (ac.HubError, OSError) as e:  # Runner.run backs off and tries again
            self.logs.append(f"cycle failed: {e}")
        self.stamp_new_inbox()
        self.ex.step()
        self.now += self.STEP

    def stamp_new_inbox(self):
        """Files carry the real clock; give a freshly delivered task.json the simulated one."""
        base = os.path.join(self.root, "inbox")
        for tid in os.listdir(base):
            tj = os.path.join(base, tid, "task.json")
            if os.path.isfile(tj) and os.path.getmtime(tj) > self.now + 3600:
                os.utime(tj, (self.now, self.now))

    def run(self, seconds, hooks=None):
        end = self.now + seconds
        while self.now < end:
            for at, fn in list((hooks or {}).items()):
                if self.now >= at:
                    fn()
                    del hooks[at]
            self.cycle()
            if all(t["status"] in ("completed", "failed", "dead") for t in self.hub.tasks.values()):
                break

    def close(self):
        shutil.rmtree(self.dir, ignore_errors=True)

    def report(self):
        st = {}
        for t in self.hub.tasks.values():
            st[t["status"]] = st.get(t["status"], 0) + 1
        reruns = sorted(tid for tid, n in self.ex.runs.items() if n > 1)
        return st, reruns


class TestManyTasksNothingLost(unittest.TestCase):
    def check(self, sim, total):
        st, reruns = sim.report()
        self.assertEqual(st, {"completed": total}, f"hub states: {st}; log tail: {sim.logs[-5:]}")
        self.assertEqual(reruns, [], "no task may run twice")
        self.assertEqual(sorted(os.listdir(os.path.join(sim.root, "inbox"))), [])

    def test_queue_longer_than_the_lease(self):
        """10 tasks pulled at once, 20 s each, 60 s leases: the last ones wait 180 s in inbox/."""
        sim = Sim(tasks=60, max_tasks=10, per_task=20, lease=60)
        try:
            sim.run(4 * 3600)
            self.check(sim, 60)
        finally:
            sim.close()

    def test_executor_restart_does_not_give_the_queue_away(self):
        """The executor is down for 90 s mid-run (an update): the queued tasks stay here."""
        sim = Sim(tasks=40, max_tasks=8, per_task=30, lease=300)
        try:
            start = sim.now
            hooks = {start + 200: lambda: setattr(sim.ex, "up", False), start + 290: lambda: setattr(sim.ex, "up", True)}
            sim.run(4 * 3600, hooks)
            self.check(sim, 40)
            self.assertEqual([e for e in sim.hub.events if e[2] == "released"], [])
        finally:
            sim.close()

    def test_more_than_64_held_tasks(self):
        """80 tasks held at once: the heartbeat must not be refused (that stopped every cycle)."""
        sim = Sim(tasks=100, max_tasks=80, per_task=2, lease=3600)
        try:
            sim.run(4 * 3600)
            self.check(sim, 100)
            self.assertFalse(any("cycle failed" in line for line in sim.logs), sim.logs[:3])
        finally:
            sim.close()

    def test_one_bad_download_keeps_the_rest_of_the_batch(self):
        sim = Sim(tasks=12, max_tasks=6, per_task=5, lease=600, inputs=True)
        sim.hub.fail_artifact.add(("t0001", "in.txt"))
        try:
            sim.run(4 * 3600)
            self.check(sim, 12)
            # Only t0001 went round again; the five delivered with it were never handed out twice.
            again = sorted({tid for (_, tid, kind, why) in sim.hub.events if kind == "leased" and why != "1"})
            self.assertEqual(again, ["t0001"])
        finally:
            sim.close()


if __name__ == "__main__":
    unittest.main()
