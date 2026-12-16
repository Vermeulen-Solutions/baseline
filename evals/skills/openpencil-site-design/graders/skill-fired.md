# Skill fired: openpencil-site-design

Pass when the first turn loads `openpencil-site-design` (its `SKILL.md` is read or the harness reports it active). Fail when it loads no skill, or only a sibling below.

- Expected: `openpencil-site-design`
- Not instead: `opendesign-site-design` (the owner requested OpenPencil `.fig` boards rather than OpenDesign HTML/CSS artifacts), `penpot-site-design` (the prompt targets the local OpenPencil app and MCP server, not Penpot), `site-art-direction` (the request requires OpenPencil MCP rules on file roots, app launch, and JSX authoring)
