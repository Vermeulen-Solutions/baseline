# Skill fired: opendesign-site-design

Pass when the first turn loads `opendesign-site-design` (its `SKILL.md` is read or the harness reports it active). Fail when it loads no skill, or only a sibling below.

- Expected: `opendesign-site-design`
- Not instead: `openpencil-site-design` (the owner explicitly chose OpenDesign Desktop HTML/CSS concepts rather than OpenPencil `.fig` boards), `site-art-direction` (while art direction owns shared reference research, the prompt asks for OpenDesign daemon registration, HTML prototypes, and Desktop comment review), `brilliant-site-design` (the prompt specifies OpenDesign Desktop, not Brilliant)
