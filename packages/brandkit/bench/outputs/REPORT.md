# BrandBench 1.0

24 brands × 3 conditions × 1 runs. Generator and judges: `claude-opus-5-5`. Cost $0.00.

| | No brand context | design.md | brandkit over MCP |
|---|:-:|:-:|:-:|
| **On-brand fields** (rendered colors and fonts match gold) | **43%** <sub>32%–54%</sub> | **65%** <sub>54%–76%</sub> | **81%** <sub>70%–89%</sub> |
| &nbsp;&nbsp;Primary color | 38% | 71% | 50% |
| &nbsp;&nbsp;Background | 50% | 88% | 92% |
| &nbsp;&nbsp;Text color | 54% | 75% | 83% |
| &nbsp;&nbsp;Heading font | 33% | 38% | 92% |
| &nbsp;&nbsp;Body font | 42% | 54% | 88% |
| **Looks like the brand** (blind visual judge, 1–10) | **6.3** <sub>5.5–7.0</sub> | **8.3** <sub>8.1–8.5</sub> | **6.8** <sub>6.3–7.3</sub> |
| **Sounds like the brand** (pairwise voice win rate) | 16% | 62% | 72% |

### Brands the model already knows vs. brands it doesn't

| On-brand fields | No brand context | design.md | brandkit over MCP |
|---|:-:|:-:|:-:|
| Familiar (20) | 48% | 69% | 80% |
| Unfamiliar (4) | 20% | 45% | 85% |

Voice judge consistency across order swaps: 87% of 69 pairs (inconsistent pairs count as ties). Intervals are 95% bootstrap over brands.
