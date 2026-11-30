// Before every test file: Assisa's choice among equivalent fixed wordings (src/features/assistant/
// natural.ts) is made deterministic. The lowest number chooses the first line of each pool and never
// a filler, so a test sees her plainest wording unless it injects its own source.
import { setNaturalRandom } from '../src/features/assistant/natural'

setNaturalRandom(() => 0)
