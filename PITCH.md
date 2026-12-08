# The Sovereign AI Stack: Zero Python. Zero Docker. Total Control.

Your ML org runs agents on a pile of Python environments and containers
you do not fully control. Phalanx replaces the pile with a stack you can
read end to end.

## What exists today

- **qsh**: a 197 KB C shell, compiled to WASM. The whole execution
  surface of an agent fits in a file smaller than a JPEG.
- **qjsm**: QuickJS host. Harness and WASM shell in one process.
- **phalanx**: multi-agent LLM harness with a terminal UI.
- **phalanxd**: runit-supervised daemon bridging WebSockets to UNIX
  sockets.
- **phalanx-ctl**: scriptable remote control.

No Python interpreter. No container runtime. No package manager at
runtime. C, one JS engine, WASM.

## The live cockpit

A 3-pane web UI over the same session the terminal runs. You watch the
agents work, you steer them, and you can drive the same session from
`phalanx-ctl` in a script.

## The review step: the CIWS

When an agent proposes a shell command, it is parsed into an AST, not
grepped. Dangerous nodes (`rm -rf /` and friends) are listed as blocked,
shown in a modal, and stripped from the safe script. Like the Navy
Phalanx, it engages before impact.

Straight talk: that review is a safety net, not the wall. The wall is
**strict Allowlist mode**: only listed commands run, everything else is
refused by default, inside a WASM sandbox. Unattended jobs run in
Allowlist mode. Attended work gets AST review plus a human click.

## Why C-native matters to you

- Footprint: one small process instead of an interpreter plus
  containers. Cheap to run per agent, per tenant, per box.
- Startup: no image pull, no virtualenv. Starts when you need it.
- Auditability: the trusted core is small enough for your security team
  to read.
- Fewer moving parts: less supply chain, fewer CVEs to track, no
  dependency drift under a running agent.
- Data stays on your hardware. Models can be local or remote; the stack
  does not care and does not phone home.

## The ask

A **40-60% workload engagement** with me for the engagement period,
under a formal commission (*Beauftragung*) with **advance payment**.

Why advance payment: this is focused senior work on a stack I built and
know cold. Capacity is reserved for you; the advance secures that
capacity and aligns both sides on delivery.

Proposed scope to agree:

1. Harden for your environment: Allowlist policies per workload.
2. Integrate with your models and data sources.
3. Production runbook: runit service, logging, upgrades.
4. Knowledge transfer so your team owns it afterwards.

Terms (rate, duration, milestone schedule, advance share) to be fixed in
the commission letter.

Next step: a 30-minute live demo of the cockpit, including a blocked
`rm -rf /`.
