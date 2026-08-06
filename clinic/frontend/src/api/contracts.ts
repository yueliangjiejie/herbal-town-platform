/** Frontend contract types aligned with contracts/openapi.yaml and FastAPI schemas. */
export interface Envelope<T>{code:number;msg:string;data:T}
export interface ConstitutionQuestion{id:string;text:string}
export interface ConstitutionResult{status:'complete'|'insufficient';scores:Record<string,number>;primary_type:string|null;secondary_types:string[];missing_items:string[];interpretation:string}
export interface PulseKnowledge{name:string;category:string;characteristics:string;differentiation:string;source:string}
export interface PulseAssessment{rate:number;candidates:{name:string;reason:string}[];notice:string}
export interface PpgResult{sample_count:number;sampling_rate:number;duration_seconds:number;signal_quality:number;heart_rate:number|null;peak_count:number;rr_intervals_ms:number[];rr_cv:number|null;rhythm:string;waveform_features:Record<string,number>;waveform:number[];warnings:string[];notice:string}
export interface TongueObservations{body_color:string;body_shape:string;coating_color:string;coating_texture:string;moisture:string;notes:string}
export interface TongueReport{id:number;image_path:string;quality:{status:string;message:string};observations:TongueObservations;review_status:number;created_at:string;notice:string}
export interface GraphNode{id:string;name:string;category:string;category_label:string;properties:Record<string,unknown>}
export interface GraphLink{source:string;target:string;name:string;evidence:string}
export interface GraphResult{found:boolean;nodes:GraphNode[];links:GraphLink[];depth:number|null}
