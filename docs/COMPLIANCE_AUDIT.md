# Compliance record / 授權與使用限制

Reviewed 2026-12-15. The [MIT license](../LICENSE) covers original studio code. Keep copyright and permission notices, including the SegmentAnyTooth notice in `backend/app/services/inference/__init__.py`. Both frontend manifests declare ISC at the package root. Confirm the intended grant before publishing that package.

## Inference and distribution / 推論與散布

The real adapter imports YOLO in-process. MIT code can enter an AGPL-covered combination while retaining its own MIT grant. The reverse does not permit MIT-only distribution of AGPL code. Treat the integration as a combined work pending legal review.

- Under [AGPL-3.0](https://choosealicense.com/licenses/agpl-3.0/) §§4–6, retain notices and license terms, identify changes, license the covered combination under AGPL and supply Corresponding Source for binaries through a permitted method. Include required build and installation scripts.
- Private, single-user loopback execution alone does not require public posting. Under §13 a modified covered version supporting remote interaction must prominently offer all remote users its Corresponding Source over the network at no charge. Review internal services too. A localhost bind cannot resolve obligations from distribution or proxy access.
- Before hosting or bundling, confirm scope with counsel, obtain appropriate [Ultralytics Enterprise coverage](https://www.ultralytics.com/license) or evaluate replacing the entire AGPL path with a permissive runtime such as ONNX Runtime and independently cleared models. Conversion alone does not clear weights or training rights.
- [HQ-SAM](https://github.com/SysCV/sam-hq) 0.3 reports MIT in package metadata, but its installed LICENSE and upstream specify [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0). Follow Apache terms alongside MIT. Include the license, preserve applicable notices and NOTICE attributions if supplied, and mark changed files.

## SegmentAnyTooth / 權重與研究成果

[Upstream](https://github.com/thangngoc89/SegmentAnyTooth) identifies MIT code and separately licensed pretrained weights. The [agreement](https://github.com/thangngoc89/SegmentAnyTooth/blob/main/SegmentAnyTooth_license_agreement.pdf) uses a broad definition of software. Confirm scope for adaptations with the licensor.

- §§2.1, 3.1, 3.3–3.4 restrict use to internal research, testing and evaluation. Commercial use requires a separate written agreement. Do not offer third-party services with covered software. Obtain prior written PI permission before sharing weights or improvements, even with another research group.
- §3.2 bars using results, including predictions, masks and insights, to train one's own similar algorithm. A competing tooth segmenter is a direct concern. A lesion detector has a different target, but similarity is undefined. Review the exact pipeline with your institution and PI before training. Human review alone does not establish clearance.
- §3.6 requires academic publications to cite [Nguyen et al. (2025)](https://doi.org/10.1016/j.jds.2025.01.003) and credit Dr. Khoa D. Nguyen and Assoc. Prof. Ding-Han Wang, Department of Dentistry, National Yang Ming Chiao Tung University. Forward all public or general-release reports and papers using the software to the PI immediately on release.

## Preview rights / 預覽照片

Syed Muhammad Faizan Ahmed, Huzaifa Ghori, Aamna Khalid, Ayesha Nooruddin, Niha Adnan, Abhishek Lal, Fahad Umer (2025). *Annotated intraoral image dataset for dental caries detection*. [Zenodo 14827784](https://zenodo.org/records/14827784) · [DOI 10.5281/zenodo.14827784](https://doi.org/10.5281/zenodo.14827784) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Dental Annotation Studio renders the same de-identified frontal photograph at two scales. Real SegmentAnyTooth CUDA inference produced 27 tooth masks and 27 distinct FDI numbers. All were accepted for display without correction, with tooth 11 selected. The caries box was adopted unchanged from Zenodo. The lower gingival margin box (`gingivitis`, `gingival_region`) was added manually for the UI demonstration and is absent from the original caries labels. These annotations illustrate visible signs only and do not establish a clinical diagnosis.

For each occlusal photograph, SegmentAnyTooth ran on CUDA and produced 14 tooth masks with 14 distinct FDI numbers. All predictions were accepted without manual correction.

**Upper occlusal view** — 6 original Zenodo caries boxes adopted unchanged, 96.29% mean tooth confidence, tooth 26 selected.

**Lower occlusal view** — 5 original Zenodo caries boxes adopted unchanged, 96.17% mean tooth confidence, tooth 36 selected.

> **These screenshots are for system feature demonstration and reference only. The demonstration annotations were not performed by a licensed dentist and do not represent a formal clinical diagnosis or medical advice.**

> **以上截圖僅為系統功能示範與參考，所有示範標註皆非專業牙醫師標註，不代表正式臨床診斷或醫療建議。**

CC BY 4.0 covers the preview photographs and source caries annotations credited above. Treat the pretrained weights and derived mask overlays under the SegmentAnyTooth Non-Commercial Use License. Confirm public reuse of overlays with the licensor before distribution. See [Nguyen et al. (2025)](https://doi.org/10.1016/j.jds.2025.01.003).

### Historical screenshots / 歷史截圖

Earlier screenshots incorporated the SegmentAnyTooth example photograph. Redistribution rights for that image remain unverified. Clones and archives can still expose it. The Zenodo grant applies only to the replacement material. No history was rewritten.

Both older PNGs remain in these commits, grouped by the commit that introduced each pair or revision (first on each line, including parallel histories).

- `c8ae14b68baff43fa5781f35a222299e2ae41c98`, `84608981405381993a2f04dd3959838d0a27cb08`
- `a4d0fd9f582db78be09d4efaf5d5a1c83fa44ceb`, `6d28ab4b582e4c4f5958081c24ad626c126c6ba8`
- `c23936017c831023da1e1c05bfe0e1d2e0a16336`, `13b40b5ad17808b18cfea909e6b8419c6679b45e`, `8540d5e215ad1d9e8007db8d7dd7de5411243f53`, `346884ed878b91f74da0fab0a5c94b6c7465df7d`, `304ce5e0f72f78085d2a6ffb78b03590139527b5`, `3792f9bbadd64920e09612d596bd12e70714fb41`, `072b47a164e69563684b05ddcdf5bbedb580a26b`, `b9244b43baa097239a400d912d32fa0e5e437b03`, `b69124ad1af27c23a383e71af5eaf445d8a66ea2`

## Packaging / 封裝

Keep dependency licenses separate. Review Ultralytics Platform and THOP (AGPL), certifi and tqdm (MPL components), OpenCV and NumPy native libraries (including LGPL components), and caniuse-lite data (CC BY 4.0). Inventory the actual release, include attribution and required sources, and check relinking obligations before distributing binaries. This record is a review aid, not a complete distribution notice bundle.
