# Skill fired: penpot-site-design

Pass when the first turn loads `penpot-site-design` (its `SKILL.md` is read or the harness reports it active). Fail when it loads no skill, or only a sibling below.

- Expected: `penpot-site-design`
- Not instead: `openpencil-site-design` (the prompt targets an existing Penpot design file rather than OpenPencil `.fig` boards), `opendesign-site-design` (the prompt uses Penpot MCP rather than OpenDesign Desktop HTML artifacts), `site-art-direction` (the request requires Penpot MCP identity checks, canvas audit rules, and boundary gates)
