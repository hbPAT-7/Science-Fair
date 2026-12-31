# Science Fair dataset review

**[Download the program](https://github.com/hbPAT-7/Science-Fair/raw/refs/heads/main/index.html)** and open the saved HTML file in a recent browser. If GitHub shows source code, use the download icon on [index.html](index.html). No installation or Google sign-in is needed. Choose **Try an example** for fictional practice data.

The research question asks whether two methods differ in their agreement with independently recorded laboratory results. This program reviews the available evidence for *E. coli* and ciprofloxacin. It keeps original records, published summaries and background papers separate. It does not generate predictions, analyze genetic markers or give clinical advice.

## Review an updated Google Sheet

1. In Google Sheets, choose **File → Download → Microsoft Excel (.xlsx)** to include every tab.
2. Open the program. Select the workbook under **Open a workbook or public table**. You can select CSV or TSV tables in the same import.
3. Review the source list. If more than one group appears, choose one at a time. Expand **Record checks** to see what was excluded.
4. Choose **Save summary CSV** to export all groups, or **Print report** for the selected group.
5. After a change, choose **Import new data** and select a fresh export. There is no live connection or writeback to Google Sheets.

In the CSV, the **Source** column shows the workbook and tab together, for example `Review.xlsx [Notes]`. Separate CSV and TSV files keep their filenames. Each study listed in the review has a **Study citation** row with the full text in **Reference**. Check the source names and citations before sharing the CSV.

For a quick check, copy the two columns starting at **J5** and **K5** through the last record, including the headings. Paste both together. This skips duplicate, group and workbook checks. A spreadsheet's own percentage can be misleading when some predictions are blank.

## What the program checks

| Table | What gets counted | Limits |
| --- | --- | --- |
| Individual records | Recognized lab results, missing reports, complete pairs and agreements | A single prediction column cannot compare two methods. |
| Lab count summary | Counts by outcome, checked against the tracker when one group and one summary are present | The summary is never added to the tracker. |
| Grouped MIC measurements | Numeric bins and summed counts, checked against the stated total when available | A minimum inhibitory concentration is a measurement. No outcome label is assigned from it. |
| Background notes | Study citations and source type | These provide context only. |
| NCBI-style AST export | Test counts by reported outcome for exact species and drug names | Tests may repeat. Counts do not represent unique samples or an independent prediction. |
| Unrecognized table | A message explaining what could be identified | No results are assumed. |

### Tracker columns

The program finds headings in the first 30 rows. Case and extra spaces are ignored. Columns may be reordered.

- **Genomic Prediction** and **Laboratory Result** are required for paired results. Only R, Resistant, S and Susceptible count. Other values, including intermediate and numeric results, are set aside. Keep unknowns blank. Never copy a laboratory outcome into a prediction cell.
- A full tracker includes **Isolate ID**, **BioSample ID** and **Selected Antibiotic**. Both IDs must be present. All rows sharing either ID within the same drug group are excluded. A row containing only a prefilled drug is ignored. Check species and provenance independently.
- An optional **Prediction B** column allows a descriptive comparison of two independently reported methods on the same records. Keep the original method in **Genomic Prediction**. Record the source and method names in your research notes. The main score uses all complete A pairs. The comparison uses only rows with A, B and the lab outcome. No methods are derived from the input.

**Agreement = matching pairs ÷ complete pairs.** A dash means there are no complete pairs. An actual 0% means pairs were available and all disagreed. When one lab outcome is absent, even perfect agreement cannot establish whether a method can distinguish both outcomes. Selecting records by outcome or requiring particular features can bias results.

## Public evidence

The built-in chart calculates the percentage-point change over 2000–2010 from the annual U.S. outpatient urinary *E. coli* rates in [Sanchez et al., Table 1](https://pmc.ncbi.nlm.nih.gov/articles/PMC3318377/). These are historical surveillance percentages. They are separate from the tracker.

The [NCBI AST documentation](https://www.ncbi.nlm.nih.gov/pathogens/docs/ast/) describes laboratory data submitted to BioSample. To review an existing AST table, choose a CSV or TSV containing **Scientific name**, **Antibiotic** and **Resistance phenotype** or **Phenotype**. Only rows with the exact names *Escherichia coli* and ciprofloxacin are counted, ignoring case and whitespace. Combined organism groups and names with extra strain descriptors are excluded. The program never joins public test rows with the tracker.

The offline guide also covers [Pataki et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC7490380/), [Moradigaravand et al.](https://pubmed.ncbi.nlm.nih.gov/30550564/), [Barczak et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC3341018/) and [Matamoros et al.](https://pubmed.ncbi.nlm.nih.gov/32255760/). These sources describe different populations and measurements. They may overlap and should not be pooled.

**Search PubMed** requests up to ten recent surveillance citations using a fixed query through [NCBI E-utilities](https://www.ncbi.nlm.nih.gov/books/NBK25500/). No file contents or names are sent. The search retrieves citation metadata, not individual data. If a browser or network blocks the request, use the direct PubMed link in the program. Check each study before citing it.

## Privacy and limits

Files are processed in browser memory. No uploads, persistent storage, tracking scripts or API keys are required. The optional PubMed search and external reference links require internet access. Keep original spreadsheets and any private research data out of this public repository.

Use one standard unencrypted XLSX workbook per import and up to 20 total files under 16 MB combined. The reader limits unpacked worksheet XML to 32 MB, text files to 8 million characters, and columns to 512. Formulas are never executed. Freshly exported cached values are used. CSV and TSV are alternatives for unsupported workbooks.

## Tests

With Node.js 22 or newer, run `node --test review.test.cjs`. Tests use generated examples and simulated search responses. No network calls or private data are needed.
