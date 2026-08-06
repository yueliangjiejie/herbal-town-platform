import request from '../utils/request'
import type{ConstitutionQuestion,ConstitutionResult,Envelope,PpgResult,PulseAssessment,PulseKnowledge,TongueObservations,TongueReport}from'./contracts'
const unwrap=<T>(response:Envelope<T>)=>response.data
export const diagnosticApi={
  questionnaire:()=>request.get<never,Envelope<{version:string;questions:ConstitutionQuestion[]}>>('/constitutions/questionnaire').then(unwrap),
  assessConstitution:(answers:Record<string,number>)=>request.post<never,Envelope<ConstitutionResult>>('/constitutions/assess',{answers}).then(unwrap),
  pulses:(params:Record<string,string>={})=>request.get<never,Envelope<{total:number;categories:string[];items:PulseKnowledge[]}>>('/pulses',{params}).then(unwrap),
  assessPulse:(body:{rate:number;position:string;rhythm:string;strength:string})=>request.post<never,Envelope<PulseAssessment>>('/pulse-assessments',body).then(unwrap),
  analyzePpg:(samples:number[],sampling_rate:number)=>request.post<never,Envelope<PpgResult>>('/ppg/analyze',{samples,sampling_rate}).then(unwrap),
  createTongue:(image_path:string,observations:TongueObservations)=>request.post<never,Envelope<TongueReport>>('/tongue-reports',{image_path,observations}).then(unwrap),
  upload:async(file:File)=>{const form=new FormData();form.append('file',file);return request.post<never,Envelope<{path:string;filename:string}>>('/upload',form).then(unwrap)},
}
