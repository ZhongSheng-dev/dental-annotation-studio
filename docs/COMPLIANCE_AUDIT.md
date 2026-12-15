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

We replaced `docs/images/studio-preview-1920x1080.png` and `docs/images/studio-preview-1366x768.png` with screenshots of an AI-generated synthetic intraoral photograph created with Nano Banana 3 and manually annotated for demonstration. Neither screenshot contains real patient data, third-party dataset imagery, or SegmentAnyTooth model outputs. This resolves the previous photograph’s redistribution risk in the working tree. Earlier Git commits remain unchanged and still contain the previous previews.

## Packaging / 封裝

Keep dependency licenses separate. Review Ultralytics Platform and THOP (AGPL), certifi and tqdm (MPL components), OpenCV and NumPy native libraries (including LGPL components), and caniuse-lite data (CC BY 4.0). Inventory the actual release, include attribution and required sources, and check relinking obligations before distributing binaries. This record is a review aid, not a complete distribution notice bundle.
