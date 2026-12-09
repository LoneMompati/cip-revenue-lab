# Customs Intelligence Platform (CIP)

A customs officer has time to open only some of the declarations arriving at a busy border. If the officer never opens a particular shipment, a large difference between its declaration and supporting documents can go unnoticed. CIP shows **which cases deserve a closer look, where reviews are delayed and how much money has actually been received**.

[Open the management dashboard](https://lonemompati.github.io/cip-revenue-lab/coursework/) · [Inspect Account HV01](https://lonemompati.github.io/cip-revenue-lab/#screening/account) · [View USD executive totals](https://lonemompati.github.io/cip-revenue-lab/#executive) · [Browse the data](coursework/data/coursework/) · [Follow the code](#follow-the-code)

Anyone can open these pages without signing in. The project uses public data and invented coursework events. It has no connection to a customs authority, a private database or a payment system. All amounts and targets illustrate how the application works.

## A 90-second code demonstration

Have the four links below open before you start. Zoom in on the highlighted lines. Explain the decision each piece of code supports, then switch back to the running dashboard.

| Time | Show this in GitHub | Suggested explanation |
|---|---|---|
| 0–20 seconds | [Read the shipment file](coursework/scripts/sample-kaggle.py#L10-L33) | “I downloaded a public dataset with 10,000 shipments. This code checks the IDs and picks the same 6,000 every time. I keep a full copy for checking and a smaller index for the dashboard.” |
| 20–40 seconds | [Prepare the cases](coursework/src/coursework-preparation.js#L7-L38) | “A duplicate payment would make performance look better than it is. This function removes identical copies and checks that each payment belongs to the right assessment. I deliberately included two duplicates to test that.” |
| 40–65 seconds | [Follow the money](coursework/src/coursework-calculations.js#L55-L83) | “Here, one assessment fell from nine thousand pula to seven thousand. I use the latest version. Two payments total four thousand, then a five-hundred-pula refund brings net cash to three thousand five hundred. That leaves the same amount unpaid.” |
| 65–90 seconds | [Open the two calculations](coursework/src/coursework-calculations.js#L145-L158) and return to [the dashboard](https://lonemompati.github.io/cip-revenue-lab/coursework/) | “Once the page loads, React displays the results from the prepared records. Sixty completed reviews out of 428 gives 14%. Cash collected is 8% of the potential. Completing a review and receiving money are different events.” |

For the invoice demonstration, keep [the lot calculation](src/commercial.js#L20-L40) and [payment rules](src/ledger.js#L31-L61) ready in two more tabs. The full explanation below is for questions. You do not need to read it all during the video.

## Start with one question

**An importer declares USD 1,015.05. Why does CIP ask an officer to look again?**

Open [SHP004167](https://lonemompati.github.io/cip-revenue-lab/?shipment=SHP004167#screening) and expand **Original FATURA total**. The number on the document matches the declaration reference, INV/40-85/952. The printed total is USD 1,355.57. For this exercise we use it as the price of one lot. Both sides of the comparison assume eight lots of the same food.

| What the officer checks | Calculation | USD |
|---|---|---:|
| Declared value | From the shipment sample | 1,015.05 |
| Modelled shipment value | 8 × 1,355.57 | 10,844.56 |
| Difference in goods value | 10,844.56 − 1,015.05 | 9,829.51 |
| Potential extra duty | 1,084.46 − 101.51 at the illustrative 10% rate | 982.95 |

Only USD 1,355.57 appears as the total on the original invoice. The lot price interpretation, quantity, goods link and account are assumptions. An officer would need to verify the goods, quantity, currency, discounts and valuation basis before deciding whether extra duty is due. A difference alone cannot establish intent.

## Walk through the working application

Open the dashboard, this guide and the USD register in separate tabs. Use a fresh private browser session for the payment example. A second tab in the same session can show the executive totals changing. For a new take, close all private windows first or use another clean profile.

| Role and question | What to click | What to explain |
|---|---|---|
| **Executive** — Which team should explain October? | Open [Executive Overview](https://lonemompati.github.io/cip-revenue-lab/coursework/). Select October 2026, all streams and month-end. Inspect September on the trend charts, then move away. | Review completion rose from 12% to 14% while cash recovery fell from 10% to 8%. A completed review can lead to a later payment or no adjustment. Ask Collections to investigate before drawing a conclusion. |
| **Risk supervisor** — Which files need attention? | Open **Review Performance**. Change the cutoff to **Month-end + 90 days**, choose **Evidence needed**, then select **Show reviews over 30 days**. | At month-end none of the 368 pending reviews was over 30 days old. At the later cutoff all 368 are. The stage filter isolates 57 awaiting evidence, including 23 vehicle cases. Assign document reviewers to this group. |
| **Finance analyst** — What could be collected next? | Open **Collections Analysis**, reset to October month-end and all debt ages. Change the collection assumption to **20%**. Compare the recorded and projected columns. | BWP 29.52m has been collected after refunds. Collecting 20% of BWP 76.58m eligible debt would add about BWP 15.32m, bringing the projection to BWP 44.84m. The slider creates no receipt. |
| **Recovery officer** — What happens after assessment? | Open [the 12 declarations on HV01](https://lonemompati.github.io/cip-revenue-lab/#screening/account). Compare SHP004167 with SHP000302. Inspect the evidence, assess the larger case and record 25000. | The account has USD 218,296.99 in potential duty across 12 cases. The payment belongs to one assessment. Open **View updated executive totals** to see its effect across all accounts. |

### Two views, two questions

The same 6,000 shipment IDs link the exercises. Their amounts should never be added together.

| | Management dashboard | Declaration recovery register |
|---|---|---|
| Purpose | Monitor the review backlog and collections | Check document evidence and post a case decision |
| Currency and population | BWP, with a selected monthly cohort | USD, with all 6,000 shipments or a filtered subset |
| Data | Generated review and accounting histories for May–October 2026 | Public shipment values, FATURA extracts, modelled quantities and local actions |
| What changes | Filters, reporting date and forecast | Assessment, payments and balance in this browser |
| Recovery denominator | Net receipts divided by frozen estimated potential | Collection progress divides receipts by assessed extra duty |

The October BWP dashboard stays at its original month-end position after a USD payment. The **USD executive overview** is the view that changes.

## Follow the code

Use these seven steps to follow a record through both applications. Each link opens the file that performs the work. The files under `docs/` are compiled for the browser. The readable source is in `coursework/src/` and `src/`.

### 1. Where do the data come from?

| Public source | Licence and access | How CIP uses it |
|---|---|---|
| Ziya, [Cross-Border Trade & Customs Delay Dataset](https://www.kaggle.com/datasets/ziya07/cross-border-trade-and-customs-delay-dataset) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/), 24 November 2026 | Sample of 6,000 distinct IDs from 10,000 simulated shipments. The source file has 22 fields. |
| Limam, M., Dhiaf, M. and Kessentini, Y. (2023), [FATURA](https://zenodo.org/records/8261508), [Kaggle version 1](https://www.kaggle.com/datasets/mibrahimm/fatura-dataset/versions/1) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), consulted 1 December 2026 | 6,000 generated invoice pages. CIP crops and enlarges totals and publishes selected page fields without identity and contact details. |

Open [sample-kaggle.py](coursework/scripts/sample-kaggle.py#L12-L33). Python reads the downloaded ZIP, checks for blank or repeated shipment IDs and ranks each ID by the SHA-256 hash of `3009:` plus that ID. Taking the first 6,000 gives the same sample on every run with the same release. The number 3009 is a reproducibility choice.

- [Full sample](coursework/data/coursework/source/kaggle-sample.json) retains all 22 fields, release hash and source details.
- [Compact shipment index](coursework/data/coursework/source/shipment-index.json) supplies just the ID, commodity and declared USD amount to the management app.
- [Combined CSV](coursework/data/coursework/cip-6000-shipments.csv) keeps the original columns and adds columns beginning with CIP_. Use **Raw** or **Download** if GitHub limits the preview. The original shipment date and the reporting cohort are different fields.

### 2. What happens when I open the website?

GitHub Pages serves a static React application. Vite packages JavaScript, styles and imported JSON when the site is built. **Opening the page does not run a Kaggle download, query a warehouse or perform OCR.** It loads a prepared snapshot. A new source release requires another preparation run, build and publication.

- In the BWP app, [the calculation module](coursework/src/coursework-calculations.js#L1-L12) builds the scenario in memory from the shipment index, prepares its records and calculates results. [RecoveryApp](coursework/src/RecoveryApp.jsx#L73-L100) shares the month, stream and cutoff across the three pages. [The URL state](coursework/src/useReportingScope.js) keeps the selection as the user navigates.
- In the USD app, [main.jsx](src/main.jsx#L1-L30) imports the prepared shipment records and reference index. It matches each declaration and constructs the starting ledger. [InvoiceEvidence.jsx](src/InvoiceEvidence.jsx#L3-L25) requests an evidence pack only when a case needs it. The 48 initial examples use individual image files. The remaining 5,952 pages are grouped into packs of 32 to avoid loading thousands of images at startup.

### 3. How are the tables prepared and linked?

Open [the scenario generator](coursework/src/coursework-dataset.js#L1-L46), then [the cleaning function](coursework/src/coursework-preparation.js#L1-L45). The monthly profiles deliberately create worsening recovery alongside improving review completion. Seed 3009 makes the histories repeatable. These patterns support a management exercise and cannot estimate an actual border underpayment rate.

To exercise the cleaning checks, the generator inserts one duplicate declaration, one duplicate receipt and extra spaces in a currency code. The preparation function normalises currency and checks dates, keys and relationships. It removes identical duplicates and rejects conflicting copies or postings allocated to the wrong declaration. This build removes two duplicate records, flags 256 uncertain extractions and identifies 237 missing invoice links. A doubtful reading stays visible for review. These counts concern the BWP scenario, separate from the USD screening queues below.

[Open the 11 prepared tables](coursework/data/coursework/prepared/) · [Read the field definitions and row counts](coursework/data/coursework/manifest.json) · [Check each month’s results](coursework/data/coursework/reconciliation.json)

| Table or group | What one row means | Why the relationship matters |
|---|---|---|
| [Declarations](coursework/data/coursework/prepared/declarations.csv) | One declaration linked to a source shipment | Count the declaration once even if it has multiple signals. |
| Invoices, warehouse entries, vehicle references and signals | One supporting record or flag | Evidence directs the investigation. It cannot create tax debt. |
| Review and release events | One dated change | Only completed officer decisions count as reviews. A release has its own timestamp. |
| [Assessment versions](coursework/data/coursework/prepared/assessmentVersions.csv) | One version of an assessment | Keep the latest effective version at the selected cutoff. |
| [Ledger postings](coursework/data/coursework/prepared/ledgerPostings.csv) and appeals | One receipt, refund, reversal or appeal event | Check both assessment ID and declaration ID. Exclude disputed or stayed amounts from the forecast. |
| Queue runs | One daily allocation exercise | Measure how long it takes to assign work separately from how long a case remains open. |

### 4. Can I trace a single assessed amount?

Search the two linked CSVs above for **SYN-005327**. Its source shipment is SHP007690. The money columns store whole cents, so 700000 represents BWP 7,000. [The calculation](coursework/src/coursework-calculations.js#L50-L90) selects events that existed by the reporting date.

| October event | Financial effect |
|---|---|
| 9 October, first assessment | BWP 9,000 due |
| 11 October, revised assessment | BWP 7,000 replaces the previous amount |
| 13 and 15 October, receipts | BWP 2,400 + 1,600 = 4,000 received |
| 17 October, refund | BWP 4,000 − 500 = 3,500 net cash |
| Closing balance | BWP 7,000 − 3,500 = **3,500 unpaid** |

Adding both versions would overstate the assessment by BWP 9,000. Joining every receipt directly to every version would duplicate cash as well. CIP selects the current version and totals postings by assessment before aggregating by declaration.

### 5. How do the dashboard measures work?

[Calculate the cohort](coursework/src/coursework-calculations.js#L108-L164) · [Inspect the forecast](coursework/src/coursework-calculations.js#L178-L190) · [Follow the Risk and Finance filters](coursework/src/reporting-model.js)

October has 428 eligible declarations. Of these, 60 have a completed officer decision. That gives 14% reviewed after rounding and 368 pending. Net recoveries of BWP 29.52m divided by BWP 369m of estimated potential give 8%. Both gauges use an illustrative 80% target. The original potential stays fixed so that a later receipt cannot change the denominator.

Current assessments of BWP 122.50m less net receipts of BWP 29.52m leave BWP 92.98m unpaid. After excluding disputes and collection stays, BWP 76,583,940.91 is eligible for the scenario. At 20%, the additional projected cash is BWP 15,316,788.18. A later refund would reduce realised cash. No forecast guarantees collection.

### 6. How does the invoice comparison work?

[Offline preparation](scripts/prepare.py#L173-L198) → [invoice references](scripts/invoice_references.py) → [match decision](src/matching.js#L1-L37) → [commercial assumptions](src/commercial.js#L1-L45)

The two public datasets have no shared transaction key. Preparation assigns distinct FATURA pages to the shipment sample and copies available annotated invoice numbers into the exercise. The application then searches for that reference. This tests the handling of references and exceptions. It does not prove that a real shipment and invoice belong together.

Tesseract reads the annotated total area offline. The reader must agree with the benchmark on amount and currency. The printed reference comes from the NUMBER annotation. A bare dollar sign, failed read or missing total requires review. The separate 24-image notebook checks the reader on a small subset and cannot establish accuracy on all 6,000 pages.

| Opening queue | Shipments | Reason |
|---|---:|---|
| Check reference | 704 | 702 missing and two ambiguous references |
| Check document | 1,100 | Amount or currency could not be verified, or the total area was missing |
| Check currency | 1,796 | Currency is ambiguous or needs a rate check |
| Positive duty gap | 2,400 | The deliberately constructed commercial scenarios |
| No positive gap | 0 | No remaining case passes all direct comparison checks with a zero gap in this release |

The 2,400 cases comprise 1,398 USD and 1,002 EUR documents. The EUR commercial examples use USD 1.20 per EUR after multiplying the lot price by quantity. The generator chooses whole lots to create larger differences. Of the 2,400 examples, 247 reach USD 10,000 in potential duty. **The 40% share is a design choice.** The other 60% include unresolved checks. They cannot be described as compliant.

For a manual exchange-rate example, open [SHP008851](https://lonemompati.github.io/cip-revenue-lab/?shipment=SHP008851#screening). Confirm the training rate to compare EUR 1,621.68 with USD 1,474.04 declared. This gives USD 1,946.02 converted and USD 47.20 in potential duty. The [seven worked examples](https://lonemompati.github.io/cip-revenue-lab/#invoice-matching) are separate from all 6,000 shipment totals.

### 7. What changes when I assess and collect?

Open [SHP000302](https://lonemompati.github.io/cip-revenue-lab/?shipment=SHP000302#screening). The model assumes the same 940 lots on each side. At USD 1,102.44 per lot, the shipment value is USD 1,036,293.60 against USD 35,062.08 declared. At the training rate of 10%, duty on each value is rounded separately. USD 103,629.36 less USD 3,506.21 gives **USD 100,123.15** in potential duty. This flat rate is a coursework assumption, not a Botswana tariff determination.

1. Inspect the original FATURA total and compare the amounts. Select **Assess $100,123.15**. This creates an amount due. Cash has not changed.
2. Type **25000** in Payment received and select **Record payment**. The case is now part paid, with **USD 75,123.15** left.
3. Open [Executive overview](https://lonemompati.github.io/cip-revenue-lab/#executive). Select a total to see the declarations behind it. The table below assumes a new browser profile with no earlier actions.

| All 6,000 shipments, USD | Potential | Assessed | Recovered | Still owed |
|---|---:|---:|---:|---:|
| Opening | 6,334,267.45 | 2,637,240.43 | 938,332.25 | 1,698,908.18 |
| After assessment | 6,334,267.45 | 2,737,363.58 | 938,332.25 | 1,799,031.33 |
| After payment | 6,334,267.45 | 2,737,363.58 | 963,332.25 | 1,774,031.33 |

[ledger.js](src/ledger.js#L31-L78) validates the action and recalculates the balance. [browserLedger.js](src/browserLedger.js) saves actions in browser storage and coordinates tabs when supported. [ExecutiveOverview.jsx](src/ExecutiveOverview.jsx) adds up the same rows. Other visitors have their own copy. The public app provides no central account, officer authentication or permanent audit trail.

## Run the checks yourself

With Node.js 22.12 or later, clone the repository and run these commands from the root. The checks use the committed data and need no Kaggle account or package installation.

```sh
git clone https://github.com/LoneMompati/cip-revenue-lab.git
cd cip-revenue-lab
node scripts/trace.mjs
node --test src/ledger.test.js coursework/src/*.test.js
```

[The trace script](scripts/trace.mjs) runs the actual calculation functions, checks that both samples share the same shipment IDs, prints the textile example and replays the USD payment in memory. It does not alter anyone’s dashboard.

### Run the two React applications

For the USD lab, run `npm ci` and `npm run dev` in the root. For the BWP dashboard, use a separate terminal in `coursework/`, run `pnpm install --frozen-lockfile` and `pnpm dev`. Run one at a time or use `npm run dev -- --port 5174` for the lab. The management app uses port 5173.

### Reproduce the data and publication

- **BWP tables.** Run `node coursework/scripts/export-coursework-data.mjs` to generate raw and prepared CSVs, a data dictionary, issue list and reconciliation. To rebuild the shipment sample first, run `python3 coursework/scripts/sample-kaggle.py shipments.zip` with the linked release.
- **USD evidence.** With Python 3.10+, Pillow, Tesseract and English language data installed, run `python3 scripts/prepare.py shipments.zip /path/to/fatura_dataset`. The unpacked folder needs images and annotations. The script checks the shipment CSV hash. Changing OCR versions can change accepted readings. Rerun the tests after regeneration.
- **Publishing.** Build the management app with `pnpm build` inside `coursework/`. Copy its dist contents into `public/coursework/` at the repository root. Run `npm run build` from the root to produce `docs/`. GitHub Pages serves that directory from the main branch. The website never reads a lecturer’s local files.

The public version is suitable for learning and demonstration. A production system would need authenticated access, authorised data feeds, a shared ledger and independent verification of invoice matches, exchange rates and legal duty rules.
