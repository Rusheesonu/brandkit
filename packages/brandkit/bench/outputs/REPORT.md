# BrandBench 1.0

24 brands × 3 conditions × 3 runs. Generator and judges: `claude-opus-5-5`. Cost $13.99.

| | No brand context | design.md | brandkit over MCP |
|---|:-:|:-:|:-:|
| **On-brand fields** (rendered colors and fonts match gold) | **46%** <sub>35%–56%</sub> | **63%** <sub>53%–73%</sub> | **95%** <sub>91%–98%</sub> |
| &nbsp;&nbsp;Primary color | 49% | 71% | 89% |
| &nbsp;&nbsp;Background | 54% | 88% | 96% |
| &nbsp;&nbsp;Text color | 56% | 75% | 96% |
| &nbsp;&nbsp;Heading font | 29% | 33% | 100% |
| &nbsp;&nbsp;Body font | 42% | 49% | 94% |
| **Looks like the brand** (blind visual judge, 1–10) | **6.4** <sub>5.7–7.1</sub> | **8.1** <sub>8.0–8.3</sub> | **7.7** <sub>7.4–7.9</sub> |
| **Sounds like the brand** (pairwise voice win rate) | 20% | 64% | 65% |

### Brands the model already knows vs. brands it doesn't

| On-brand fields | No brand context | design.md | brandkit over MCP |
|---|:-:|:-:|:-:|
| Familiar (20) | 50% | 67% | 95% |
| Unfamiliar (4) | 27% | 43% | 95% |

Voice judge consistency across order swaps: 82% of 207 pairs (inconsistent pairs count as ties). Intervals are 95% bootstrap over brands.
