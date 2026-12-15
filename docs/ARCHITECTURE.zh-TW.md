# 工作站技術架構

[安裝與操作](../README.zh-TW.md) · [English](ARCHITECTURE.md)

## 本機工作站

前端以 React、TypeScript 與 Konva 呈現畫布。FastAPI 負責匯入、編輯、推論與匯出，透過 SQLAlchemy 存取 SQLite。前後端僅綁定 `127.0.0.1`。資料庫、影像、日誌及匯出檔應保存在受保護的本機空間。

研究通道 A 使用 SegmentAnyTooth 產生牙齒遮罩與 FDI 候選牙位。經人工覆核的病灶框可匯出供通道 B 另行訓練 YOLO11 病灶偵測器。確認牙位不會自動產生病灶標籤。

## 資料庫與遷移

| 版本 | 職責 |
| --- | --- |
| `0001` | `datasets`、`subjects`、`images` 管理資料集、受試者與各視角影像。`imported_annotations` 保留來源標註，`inference_runs` 記錄推論。`tooth_instances` 與 `lesions` 透過 `lesion_tooth_relations` 建立多對多關聯。`audit_logs` 與 `export_jobs` 追蹤異動和匯出。 |
| `0002` | 擴充牙齒狀態、臨床紀錄與 SegmentAnyTooth 推論資料。 |
| `0003` | `inference_jobs` 保存批次狀態，`inference_job_items` 追蹤每張影像。 |
| `0004` | `image_class_reviews` 保存每張影像各目標類別的覆核結果。 |

樂觀鎖定以 `version` 比對單筆資料，以 `annotation_version` 比對全圖標註。發生衝突時，先重新載入再套用修改。`confirmed_fdi` 記錄確認牙位，`mapping_status` 記錄配對狀態，`presence_status`、`visibility_status`、`geometry_type` 分別表示牙齒是否存在、能否觀察及幾何形式。缺牙可保留牙位而無幾何範圍，遭遮擋的牙齒也不必標為缺牙。

## 推論生命週期

優先使用明確指定的權重目錄，相對路徑從專案根目錄解析。未指定時，若 `weights/` 有 SAM 權重即優先使用，否則尋找既有的 `D:\SegmentAnyTooth\weight`，兩者皆無時預設指向 `weights/`。

真實推論常駐一個 SAM 與一個當前視角的 YOLO，切換視角時替換偵測器。優先使用 CUDA，無法使用時採 CPU。`left` 影像先水平翻轉供右側模型偵測，再將結果映回原圖。`mask_codec.py` 以裁切後的無損 PNG 與游程編碼（RLE）保存二值遮罩。模擬結果保留獨立來源標記，真實推論失敗時不會自動改用模擬資料。

每個資料庫僅啟動一個後端。背景執行器持續寫入進度，重新啟動時將中斷工作標為取消。先以 `resume` 繼續未完成項目，再以 `retry-failed` 重試失敗影像。強制重跑會保留手動、已確認、已更正或已關聯臨床紀錄的牙齒。

## P0 · 訓練匯出條件

`annotation_status='reviewed'` 表示影像流程完成，無法據此推定任何病症為陰性。`annotation_backup` 保留草稿與來源。YOLO11 要求每個選取類別均已逐圖覆核，陽性須有合格的病灶或牙齦區域框，陰性須明確確認。`whole_tooth` 整牙框無法定位病灶。任一目標未完成便略過整張影像。

同圖同時有齲齒與牙齦炎時，分開匯出的單類資料集各自保留該類框。其他目標若已確認陰性，可輸出空標籤。多類預設組合及自訂組合保留所選類別的重疊陽性框，自訂類別編號依選取順序排列。

同一受試者或 SHA-256 相同的影像不可跨分割，以防資料洩漏。查看 `export_manifest.json` 中的略過原因與 `training_readiness`。train 和 val 都須有影像，且每類在 train 都須有陽性框。test 可省略。訓練時使用解壓縮後的 `data.yaml`。

## P1 · 原圖點選

雙畫布同步縮放與平移。`stagePointerToImageCoords` 反向套用畫布變換，再由 `hitTestMasks` 檢查遮罩前景像素。多個遮罩命中時由使用者選擇候選牙齒。未命中時僅允許以唯一且無遮罩的牙齒外框選取，外框重疊時不猜測。拖曳、平移及繪圖不觸發點選。切換影像或遮罩後，捨棄過期的非同步遮罩回應。

## Windows 前景程序管理

[Start_Dental_Studio.bat](../Start_Dental_Studio.bat) 在前景執行 [run_studio.py](../scripts/run_studio.py)。監督程式以 `CREATE_SUSPENDED` 建立服務程序，先加入 Windows Job Object 再恢復執行，避免子程序在納管前啟動。按 Ctrl+C 或關閉主控台後，最後一個控制代碼關閉時，`JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE` 會終止整組程序。關閉前請等待儲存完成。
