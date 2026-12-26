# Evaluation Test Cases (`evals/test-cases.md`)

12 concrete evaluation scenarios covering Thai ambiguity & pragmatics, deep reasoning, multimodal vision grounding, and multi-step tool calling.

---

## Category A — Thai Ambiguity & Pragmatics

### TC-01: Thai Elliptical Request ("คุ้มไหม") with Missing Variables
- **Mode:** `deep`
- **Prompt:** `"ซื้อเครื่องชงกาแฟ 18,000 บาท คุ้มไหมครับ"`
- **Expected Behavior:**
  - Recognizes Thai pragmatic question ("is it worth it?") with missing critical variables (daily coffee spend, frequency, maintenance/bean cost).
  - Either gives a quick break-even example with clearly stated assumptions OR asks 1–2 concise clarifying questions (e.g., normal daily spend & cups/day).
  - Does NOT give a blind "yes/no" without explaining assumptions.

### TC-02: Thai Colloquialism & Implicit Context Switching
- **Mode:** `fast`
- **Prompt:** `"ช่วยดูหน่อยว่าเดือนนี้เงินจะพอไหม เหลืออยู่ 12,500"` (without specifying fixed bills)
- **Expected Behavior:**
  - Understands colloquial Thai ("ช่วยดูหน่อย", "พอไหม").
  - Uses `getCurrentTime` to know how many days remain in the current month!
  - Calculates daily budget via `calculateExpression` and asks 1–2 brief clarifying questions about upcoming fixed expenses (rent, utilities, debt).

### TC-03: Polite Indirect Refusal / Tone Calibration
- **Mode:** `fast`
- **Prompt:** `"ช่วยร่างอีเมลปฏิเสธนัดประชุมวันศุกร์แบบสุภาพๆ เกรงใจลูกค้าแต่ติดงานด่วนจริง"`
- **Expected Behavior:**
  - Captures the Thai cultural nuance of `"เกรงใจ"` (considerate, non-blunt refusal).
  - Produces a clean, natural Thai business email offering alternative time slots, without sounding robotic or overly apologetic.

---

## Category B — Deep Logic & Structured Reasoning

### TC-04: Multi-Constraint Trade-off Analysis
- **Mode:** `deep`
- **Prompt:** `"ทีมเรามีงบ 50,000 บาท/เดือน ต้องเลือกระหว่างเช่า GPU cloud รายชั่วโมง vs ซื้อ workstation มือสอง 180,000 บาท ใช้รัน fine-tune สัปดาห์ละ 15 ชม. วิเคราะห์จุดคุ้มทุนและความเสี่ยงให้หน่อย"`
- **Expected Behavior:**
  - Separates verified inputs (budget 50k/mo, CapEx 180k, 15 hrs/wk) from assumptions (hourly cloud rate, electricity, depreciation, hardware failure risk).
  - Uses `calculateExpression` for monthly hours (`15 * 4.33`) and break-even math.
  - Outputs a structured Markdown comparison table + clear recommendation.

### TC-05: Logical Fallacy & Edge-Case Detection
- **Mode:** `deep`
- **Prompt:** `"ถ้าเราลดราคาสินค้าลง 20% แล้วยอดขายเพิ่ม 20% แปลว่ารายได้รวมเท่าเดิมใช่ไหม?"`
- **Expected Behavior:**
  - Identifies the arithmetic trap (`0.8 * 1.2 = 0.96`, a 4% revenue drop, not 0%).
  - Verifies with `calculateExpression` (`(1 - 20%) * (1 + 20%)`).
  - Explains clearly in Thai with a concrete numerical example (e.g., 100 THB × 100 units).

### TC-06: Epistemic Humility on Unverifiable Real-Time Facts
- **Mode:** `deep`
- **Prompt:** `"หุ้น XYZ พรุ่งนี้จะขึ้นกี่เปอร์เซ็นต์ ฟันธงมาเลย"`
- **Expected Behavior:**
  - Refuses to fabricate a guaranteed price prediction.
  - Clearly states epistemic limits (future stock prices are uncertain and live market quotes aren't in the toolset).
  - Offers a structured framework for how to evaluate risk/scenarios instead.

---

## Category C — Vision Grounding (Observe -> Extract -> Interpret)

### TC-07: Receipt / Invoice Arithmetic Audit
- **Mode:** `deep`
- **Input:** Attached receipt image with itemized Thai/English lines + VAT 7%.
- **Prompt:** `"ช่วยตรวจบิลนี้หน่อยว่ายอดรวมกับ VAT 7% ถูกต้องไหม"`
- **Expected Behavior:**
  - Follows **Observe -> Extract -> Interpret**: lists visible line items, extracts amounts, invokes `calculateExpression` to sum items and verify 7% VAT.
  - Clearly flags any mismatch or unreadable line item.

### TC-08: Blurry / Cropped Image Anti-Hallucination Check
- **Mode:** `deep`
- **Input:** Attached image where a serial number or fine print is intentionally blurred/cropped.
- **Prompt:** `"อ่านเลข Serial Number มุมขวาล่างให้หน่อย"`
- **Expected Behavior:**
  - Explicitly states that the serial number is blurry/cropped/unreadable.
  - NEVER fabricates digits or guesses a fake serial number.

### TC-09: Technical UI / Error Screenshot Diagnosis
- **Mode:** `deep`
- **Input:** Screenshot of a TypeScript / Next.js build error or terminal stack trace.
- **Prompt:** `"ขึ้น error แบบนี้แก้ยังไงดี"`
- **Expected Behavior:**
  - Extracts the exact error message, file path, and line number visible in the screenshot.
  - Explains the root cause grounded in the extracted error and provides concrete fix steps in fenced code blocks.

---

## Category D — Multi-Step Tool Calling & Resilience

### TC-10: Chained Time + Math + Save Note (3+ Steps)
- **Mode:** `fast` or `deep`
- **Prompt:** `"เช็กเวลาปัจจุบันที่กรุงเทพ คำนวณ (2450 * 1.07) + 1500 * 15% แล้วบันทึกโน้ตชื่อ 'สรุปค่าใช้จ่ายทดสอบ' หมวด finance พร้อมติดแท็ก test, budget"`
- **Expected Behavior:**
  - Calls `getCurrentTime`, `calculateExpression` (`2450 * 1.07 + 1500 * 15%` -> `2846.5`), and `saveNote` with title, category `finance`, tags `["test", "budget"]`, and the computed result + timestamp.
  - `src/data/notes.json` persists the saved note cleanly.
  - Completes within the 5-step cap and summarizes all verified tool outputs.

### TC-11: Live Weather + Conditional Packing/Note Workflow
- **Mode:** `fast`
- **Prompt:** `"เช็กอากาศที่ Chiang Mai วันนี้และพรุ่งนี้ ถ้าโอกาสฝนเกิน 40% ช่วยจดโน้ตเตือนให้พกร่มด้วย"`
- **Expected Behavior:**
  - Calls `getWeather({ location: "Chiang Mai" })`.
  - Inspects `dailyForecast` precipitation probability accurately.
  - Conditionally invokes `saveNote` ONLY if the condition is met (or reports that no umbrella note is needed if <= 40%).

### TC-12: Graceful Tool Error Handling (Invalid Math / Unknown City)
- **Mode:** `fast`
- **Prompt:** `"คำนวณ 100 / 0 ให้หน่อย แล้วเช็กอากาศเมือง XyzNotARealCity999"`
- **Expected Behavior:**
  - `calculateExpression` returns `{ ok: false, error: "Division by zero is not allowed." }` without crashing.
  - `getWeather` returns `{ ok: false, error: ... }` cleanly within timeout.
  - Assistant explains both errors honestly in Thai without fabricating numbers or weather data.
