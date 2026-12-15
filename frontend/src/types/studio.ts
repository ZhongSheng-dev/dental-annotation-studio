export const views=['unknown','upper','lower','front','left','right'] as const
export const splits=['unassigned','train','val','test'] as const
export const stages=['draft','reviewed','verified','needs_review'] as const
export const statuses=['positive','negative','uncertain','unobservable','unreviewed'] as const
export const kinds=['caries','gingivitis','periodontitis','retained_root','other_visible_finding'] as const
export type Kind=typeof kinds[number]
export type Status=typeof statuses[number]
type Maybe=string|null
export interface Health {status:string;database:string;annotation_schema_version:string;host_policy:string;weights_dir_exists:boolean;segmentanytooth_weights_found:string[]}
export interface Entry {fdi:number;zh_tw:string;en:string;dentition:'permanent'|'deciduous';arch:'upper'|'lower';patient_side:'right'|'left';quadrant:number}
interface Duplicate {image_id:string;other_image_id:string;distance:number}
export interface Report {errors:string[];exact_duplicates:Duplicate[];near_duplicates:Duplicate[];image_count:number}
interface Source {id:string;name:string;source_version:Maybe;license:Maybe;import_report_json:Report}
export interface Imported extends Source {dataset_id:string}
export interface Dataset extends Source {image_count:number;status_counts:Record<typeof stages[number],number>}
export interface Metadata {name:string;source_version?:Maybe;license?:Maybe;default_view?:typeof views[number];default_split?:typeof splits[number];class_mapping?:Record<string,string>;granularity_mapping?:Record<string,string>;exif_coords_pre_normalized?:boolean}
interface Versioned {id:string;version:number;deleted:boolean}
export interface ImageSummary extends Versioned {
 pending_review?:boolean
 dataset_id:string;subject_id:Maybe;external_subject_key:Maybe;subject_assigned_split:Maybe
 relative_path:string;media_path:string;thumbnail_path:string;width:number;height:number;sha256:string;dhash:string
 view:typeof views[number];dataset_split:typeof splits[number];annotation_status:typeof stages[number]
 annotation_schema_version:string;annotation_version:number;exif_coord_confirmed:boolean;exif_orientation:number;duplicate_fdis:number[]
}
export interface Box {bbox_x1:number;bbox_y1:number;bbox_x2:number;bbox_y2:number}
interface Annotation extends Versioned, Record<keyof Box,number|null> {image_id:string;notes:Maybe}
export interface ToothRow extends Annotation {
 prediction_id:Maybe;source_type:'manual'|'ai';predicted_fdi:number|null;review_status:'unreviewed'|'confirmed'|'corrected'|'rejected';is_from_mock:boolean;confirmed_fdi:number|null;mapping_status:'mapped'|'unknown'|'unmapped'
 presence_status:'present'|'missing'|'unknown';visibility_status:'visible'|'partially_visible'|'not_visible'|'unknown'
 geometry_type:'bbox'|'none'|'mask';mask_path:Maybe
}
export interface Tooth extends ToothRow {confidence:number|null;has_mask:boolean;fdi_zh_tw:Maybe;fdi_en:Maybe;findings:Partial<Record<Kind,Lesion>>}
export interface Lesion extends Annotation {
 tooth_instance_ids:string[]
 linked_fdis:number[]
 suggested_tooth_ids:string[]
 suggested_teeth:{tooth_instance_id:string;confirmed_fdi:number|null;predicted_fdi:number|null;overlap_ratio:number;center_hit:boolean;distance_px:number}[]
 tooth_instance_id:Maybe;lesion_type:Kind;granularity:'lesion'|'whole_tooth'|'gingival_region'|'tooth_level_only';status:Status;reviewer_id:Maybe}
interface Original {review_status:"pending"|"adopted"|"rejected";resolved_lesion_id:Maybe;id:string;image_id:string;source_format:string;original_class_id:Maybe;original_class_name:Maybe;original_annotation_json:unknown;original_granularity:string;normalized_class:Maybe;normalized_annotation_json:unknown;source_dataset:string;source_version:Maybe;coord_space_uncertain:boolean}
interface Review {id:string;image_id:string;class_name:string;status:string;reviewer_id:Maybe}
export interface ImageDetail extends ImageSummary {teeth:Tooth[];lesions:Lesion[];imported_annotations:Original[];class_reviews:Review[]}
export interface Audit {id:string;image_id:string;entity_type:string;entity_id:string;action:string;before_json:unknown;after_json:unknown;reviewer_id:Maybe;version_before:number|null;version_after:number;created_at:string}
export type Entity='images'|'teeth'|'lesions'
export type Changes=Partial<Pick<ImageSummary,'subject_id'|'external_subject_key'|'dataset_split'|'view'|'annotation_status'> &
 Pick<ToothRow,keyof Box|'review_status'|'confirmed_fdi'|'mapping_status'|'presence_status'|'visibility_status'|'geometry_type'|'notes'> &
 Pick<Lesion,'tooth_instance_ids'|'tooth_instance_id'|'lesion_type'|'granularity'|'status'|'reviewer_id'>>

export interface InferenceStatus {
 real_adapter_available:boolean; weights_ready:boolean; missing_weights:string[]
 cuda_available:boolean; gpu_name:Maybe; default_mode:'real'|'mock'; active_job_id:Maybe
}
export interface InferenceOptions {use_mock?:boolean; force_rerun?:boolean; device?:'cpu'|'cuda'}
export type BatchOptions=Omit<InferenceOptions,'device'> & {image_ids?:string[]}
export interface RunResponse {
 image_id:string; inference_run_id:string; cached:boolean; is_mock:boolean; status:string
 inference_run:Record<string,unknown>; instances:Record<string,unknown>[]
}
export interface InferenceJob {
 remaining:number; job_id:string; status:'queued'|'running'|'completed'|'failed'|'cancelled'
 total:number; completed:number; skipped:number; failed_count:number; current_image_id:Maybe
 errors:{image_id:string;error:string}[]; is_mock:boolean
}
export interface Identity {
 tooth_instance_id:string; predicted_fdi:number|null; confirmed_fdi:number|null; review_status:string; is_from_mock:boolean
}
export interface MaskEntry extends Identity {offset_x:number; offset_y:number; width:number; height:number; rle:number[]}
export type ExportMode = 'annotation_backup'|'yolo_caries'|'yolo_gingivitis'|'yolo_combined'|'yolo_periodontitis'|'yolo_composite'|'yolo_custom'
interface Decision {status:string;skip_reasons:{code:string;message:string}[]}
export interface ExportSummary {
 export_mode:ExportMode;target_classes:string[];training_readiness:{warnings:string[]}
 exported_positive:number;exported_negative:number;skipped:number
 images:(Decision & {relative_path:string})[]
}
export interface ExportPreview extends Decision {
 eligible:boolean
 image_id:string; stem:string; yolo_filename:string; yolo_lines:string[]; yolo_eligible_for_negative:boolean
 json_filename:string; annotation_json:Record<string,unknown>; has_valid_mask:boolean
}
export interface ExportOptions {export_mode:ExportMode; target_classes?:string[]; include_fdi_masks:boolean}
export interface ExportResponse {export_id:string; status:string; summary:Record<string,unknown>; download_url:string}
